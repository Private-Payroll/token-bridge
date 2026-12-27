// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.30;

// Research code. Not audited, not deployed, not for production use. One source for Ethereum and Tron.

interface IBalance {
    function balanceOf(address owner) external view returns (uint256);
}

/// Holds the funds of one bridge. It has no owner, and its code and settings can never change.
contract Lockbox {
    enum State { None, Pending, Credited }

    struct Deposit {
        address token;
        uint64 amount; // the amount received, not the amount sent
        State state;
        address depositor; // the only one who can refund it
        address creditAddress; // the bridge's one-time address that has to send the first credit
        bytes32 to; // a Midnight address
    }

    uint256 private constant SECP256K1_N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141;
    uint256 public immutable rootX;
    uint8 public immutable rootV; // 27 if the root key's y is even, 28 if it is odd
    bytes32 public immutable requester;
    bytes32 private immutable requesterHex1;
    bytes32 private immutable requesterHex2;
    uint256 public immutable defaultLimit;

    uint64 public nextDepositId;
    bool private entered;
    mapping(address => uint256) public tokenLimit;
    mapping(uint64 => Deposit) public deposits;
    mapping(address => uint256) public totalPending;
    mapping(address => uint256) public totalCredited;
    mapping(bytes32 => bool) public withdrawalPaid;

    event Deposited(uint64 indexed depositId, address indexed token, uint64 amount, bytes32 to, address depositor, address creditAddress);
    event Refunded(uint64 indexed depositId, address destination);
    event Credited(uint64 indexed depositId);
    event WithdrawalPaid(bytes32 indexed withdrawalId, address indexed token, uint64 amount, address destination);

    modifier nonReentrant() {
        require(!entered, "reentrant call");
        entered = true;
        _;
        entered = false;
    }

    constructor(uint256 x, uint8 v, bytes32 requester_, address[] memory tokens, uint256[] memory limits, uint256 defaultLimit_) {
        require(requester_ != 0, "requester not set");
        require(tokens.length == limits.length, "length mismatch");
        (rootX, rootV, requester, defaultLimit) = (x, v, requester_, defaultLimit_);
        (requesterHex1, requesterHex2) = _hex(requester_);
        for (uint256 i = 0; i < tokens.length; i++) {
            require(tokens[i] != address(0) && limits[i] > 0 && tokenLimit[tokens[i]] == 0, "zero or duplicate token");
            tokenLimit[tokens[i]] = limits[i];
        }
        require(x < SECP256K1_N && deriveAddress(0) != address(0), "invalid root key");
    }

    /// Takes tokens in. ETH or TRX sent with the call goes to the credit address of `path`, to pay for the order that credits the deposit.
    function deposit(address token, uint256 amount, bytes32 to, bytes32 path) external payable nonReentrant returns (uint64 depositId) {
        require(to != 0, "recipient not set");
        require(limitOf(token) > 0, "unsupported token");
        address creditAddress = deriveAddress(path);
        uint256 before = IBalance(token).balanceOf(address(this));
        require(before >= totalPending[token] + totalCredited[token], "insufficient backing");
        _call(token, abi.encodeWithSignature("transferFrom(address,address,uint256)", msg.sender, address(this), amount));
        uint256 held = IBalance(token).balanceOf(address(this));
        require(held > before, "no tokens received");
        uint256 received = held - before;
        require(received <= type(uint64).max, "amount exceeds uint64");
        depositId = nextDepositId++;
        deposits[depositId] = Deposit(token, uint64(received), State.Pending, msg.sender, creditAddress, to);
        totalPending[token] += received;
        if (msg.value > 0) {
            (bool ok, ) = creditAddress.call{value: msg.value}("");
            require(ok, "gas transfer failed");
        }
        emit Deposited(depositId, token, uint64(received), to, msg.sender, creditAddress);
    }

    /// Returns a pending deposit to any address its depositor chooses.
    function refund(uint64 depositId, address destination) external nonReentrant {
        Deposit memory d = deposits[depositId];
        require(d.state == State.Pending, "deposit not pending");
        require(msg.sender == d.depositor, "caller is not the depositor");
        delete deposits[depositId];
        totalPending[d.token] -= d.amount;
        _send(d.token, destination, d.amount);
        emit Refunded(depositId, destination);
    }

    /// The address that Sig Network derives for the requester and a path.
    function deriveAddress(bytes32 path) public view returns (address) {
        (bytes32 a, bytes32 b) = _hex(path);
        uint256 e = uint256(keccak256(abi.encodePacked(
            "sig.network derivation:2:bidirectional:midnight:mainnet:", requesterHex1, requesterHex2, ":", a, b)));
        // ecrecover with r = s = x gives Root - (hash / x) * G, so this hash makes it Root + e * G.
        // Tron's ecrecover puts a byte 0x41 in front of the address. Solidity cuts it off before it compares or returns an address.
        return ecrecover(bytes32(SECP256K1_N - mulmod(rootX, e, SECP256K1_N)), rootV, bytes32(rootX), bytes32(rootX));
    }

    function limitOf(address token) public view returns (uint256) {
        return tokenLimit[token] == 0 ? defaultLimit : tokenLimit[token];
    }

    /// Credits a deposit. The first call has to come from its credit address. Any later call changes nothing and may come from anyone.
    function credit(address token, uint64 amount, bytes32 to, uint64 depositId, uint64 deadline) external nonReentrant returns (bool) {
        _onOrder(false);
        Deposit storage d = deposits[depositId];
        require(d.state != State.None, "unknown deposit");
        require(d.token == token && d.amount == amount && d.to == to, "deposit mismatch");
        if (d.state == State.Credited) return true;
        require(msg.sender == d.creditAddress, "caller is not the credit address");
        require(block.timestamp <= deadline, "order expired");
        require(IBalance(token).balanceOf(address(this)) >= totalPending[token] + totalCredited[token], "insufficient backing");
        d.state = State.Credited;
        totalPending[token] -= amount;
        totalCredited[token] += amount;
        require(totalCredited[token] <= limitOf(token), "limit exceeded");
        _onOrder(true);
        emit Credited(depositId);
        return true;
    }

    /// Pays a withdrawal, once for each withdrawal id. Only an address of the bridge can order it.
    function pay(address token, uint64 amount, address destination, bytes32 withdrawalId, bytes32 path) external nonReentrant returns (bool) {
        _onOrder(false);
        require(msg.sender == deriveAddress(path), "caller is not the bridge");
        _pay(token, amount, destination, withdrawalId);
        return true;
    }

    /// A hook, empty here and overridden by LockboxWithRecovery. Runs before every order (false) and after a deposit is credited (true).
    function _onOrder(bool didCredit) internal virtual {}

    function _pay(address token, uint64 amount, address destination, bytes32 withdrawalId) internal {
        require(!withdrawalPaid[withdrawalId], "already paid");
        require(amount > 0 && amount <= totalCredited[token], "amount exceeds credited balance");
        withdrawalPaid[withdrawalId] = true;
        totalCredited[token] -= amount;
        _send(token, destination, amount);
        require(IBalance(token).balanceOf(address(this)) >= totalPending[token], "would use pending funds");
        emit WithdrawalPaid(withdrawalId, token, amount, destination);
    }

    function _send(address token, address destination, uint256 amount) private {
        require(destination != address(0) && destination != address(this), "invalid destination");
        uint256 before = IBalance(token).balanceOf(address(this));
        _call(token, abi.encodeWithSignature("transfer(address,uint256)", destination, amount));
        require(IBalance(token).balanceOf(address(this)) + amount == before, "transfer amount mismatch");
    }

    /// Checks only whether the call failed, not what it returned: some tokens return nothing, and some return false after a transfer that worked.
    function _call(address token, bytes memory data) private {
        (bool ok, ) = token.call(data);
        require(ok, "token call failed");
    }

    /// 32 bytes as 64 lower case hexadecimal characters.
    function _hex(bytes32 b) private pure returns (bytes32 first, bytes32 second) {
        for (uint256 i = 0; i < 32; i++) {
            uint256 h = uint8(b[i]) >> 4;
            uint256 l = uint8(b[i]) & 15;
            uint256 two = ((h < 10 ? h + 48 : h + 87) << 8) | (l < 10 ? l + 48 : l + 87);
            if (i < 16) first |= bytes32(two << (240 - 16 * i));
            else second |= bytes32(two << (240 - 16 * (i - 16)));
        }
    }
}
