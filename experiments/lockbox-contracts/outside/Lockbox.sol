// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.30;

// Research. Never audited, never deployed, not ready for use. The same source is meant for Ethereum and for Tron.

interface IBalance {
    function balanceOf(address owner) external view returns (uint256);
}

/// Holds the money of one bridge. Nobody owns it, and nothing in it can be changed.
contract Lockbox {
    enum State { none, waiting, counted }

    struct Deposit {
        address token;
        uint64 amount; // what arrived, not what was sent
        State state;
        address from; // the only one who can refund it
        address taker; // the bridge's one-time address that has to take it first
        bytes32 to; // a Midnight address
    }

    uint256 private constant N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141;
    uint256 public immutable rootX;
    uint8 public immutable rootV; // 27 if the root key's y is even, 28 if it is odd
    bytes32 public immutable asker;
    bytes32 private immutable askerHex1;
    bytes32 private immutable askerHex2;
    uint256 public immutable otherLimit;

    uint64 public next;
    bool private busy;
    mapping(address => uint256) public namedLimit;
    mapping(uint64 => Deposit) public deposits;
    mapping(address => uint256) public waiting;
    mapping(address => uint256) public counted;
    mapping(bytes32 => bool) public paid;

    event Deposited(uint64 indexed number, address indexed token, uint64 amount, bytes32 to, address from, address taker);
    event Refunded(uint64 indexed number, address back);
    event Counted(uint64 indexed number);
    event Paid(bytes32 indexed id, address indexed token, uint64 amount, address to);

    modifier once() {
        require(!busy, "busy");
        busy = true;
        _;
        busy = false;
    }

    constructor(uint256 x, uint8 v, bytes32 asker_, address[] memory tokens, uint256[] memory limits, uint256 other) {
        require(asker_ != 0, "no asker");
        require(tokens.length == limits.length, "tokens and limits differ");
        (rootX, rootV, asker, otherLimit) = (x, v, asker_, other);
        (askerHex1, askerHex2) = _hex(asker_);
        for (uint256 i = 0; i < tokens.length; i++) {
            require(tokens[i] != address(0) && limits[i] > 0 && namedLimit[tokens[i]] == 0, "empty or repeated token");
            namedLimit[tokens[i]] = limits[i];
        }
        require(x < N && derived(0) != address(0), "bad root key");
    }

    /// Takes tokens in. The coin sent along goes to the one-time address of `path`, to pay for the order that counts the deposit.
    function deposit(address token, uint256 amount, bytes32 to, bytes32 path) external payable once returns (uint64 number) {
        require(to != 0, "no Midnight address");
        require(limitOf(token) > 0, "this token is never counted");
        address taker = derived(path);
        uint256 before = IBalance(token).balanceOf(address(this));
        require(before >= waiting[token] + counted[token], "money is missing");
        _call(token, abi.encodeWithSignature("transferFrom(address,address,uint256)", msg.sender, address(this), amount));
        uint256 held = IBalance(token).balanceOf(address(this));
        require(held > before, "nothing arrived");
        uint256 arrived = held - before;
        require(arrived <= type(uint64).max, "too much for one deposit");
        number = next++;
        deposits[number] = Deposit(token, uint64(arrived), State.waiting, msg.sender, taker, to);
        waiting[token] += arrived;
        if (msg.value > 0) {
            (bool ok, ) = taker.call{value: msg.value}("");
            require(ok, "the fee money was refused");
        }
        emit Deposited(number, token, uint64(arrived), to, msg.sender, taker);
    }

    /// Gives a deposit back, to any address its depositor names, as long as it is not counted.
    function refund(uint64 number, address back) external once {
        Deposit memory d = deposits[number];
        require(d.state == State.waiting, "not waiting");
        require(msg.sender == d.from, "not the depositor");
        delete deposits[number];
        waiting[d.token] -= d.amount;
        _send(d.token, back, d.amount);
        emit Refunded(number, back);
    }

    /// The address that the signers derive for the asker and a path.
    function derived(bytes32 path) public view returns (address) {
        (bytes32 a, bytes32 b) = _hex(path);
        uint256 e = uint256(keccak256(abi.encodePacked(
            "sig.network derivation:2:bidirectional:midnight:mainnet:", askerHex1, askerHex2, ":", a, b)));
        // ecrecover with r = s = x gives Root - (hash / x) * G, so this hash makes it Root + e * G.
        // Tron's puts a byte 41 in front of the address. Solidity cuts it off before it compares or returns an address.
        return ecrecover(bytes32(N - mulmod(rootX, e, N)), rootV, bytes32(rootX), bytes32(rootX));
    }

    function limitOf(address token) public view returns (uint256) {
        return namedLimit[token] == 0 ? otherLimit : namedLimit[token];
    }

    /// Counts a deposit: only its one-time address the first time, anyone after that, which changes nothing.
    function take(address token, uint64 amount, bytes32 to, uint64 number, uint64 until) external once returns (bool) {
        _onOrder(false);
        Deposit storage d = deposits[number];
        require(d.state != State.none, "no such deposit");
        require(d.token == token && d.amount == amount && d.to == to, "not this deposit");
        if (d.state == State.counted) return true;
        require(msg.sender == d.taker, "not its one-time address");
        require(block.timestamp <= until, "the order has ended");
        require(IBalance(token).balanceOf(address(this)) >= waiting[token] + counted[token], "money is missing");
        d.state = State.counted;
        waiting[token] -= amount;
        counted[token] += amount;
        require(counted[token] <= limitOf(token), "limit reached");
        _onOrder(true);
        emit Counted(number);
        return true;
    }

    /// Pays a withdrawal, once for each id. Only an address of the bridge can order it.
    function pay(address token, uint64 amount, address to, bytes32 id, bytes32 path) external once returns (bool) {
        _onOrder(false);
        require(msg.sender == derived(path), "not the bridge");
        _pay(token, amount, to, id);
        return true;
    }

    /// Does nothing here. The optional rescue looks at every order before it (false), and again when it counted a deposit (true).
    function _onOrder(bool didCount) internal virtual {}

    function _pay(address token, uint64 amount, address to, bytes32 id) internal {
        require(!paid[id], "already paid");
        require(amount > 0 && amount <= counted[token], "not that much is counted");
        paid[id] = true;
        counted[token] -= amount;
        _send(token, to, amount);
        require(IBalance(token).balanceOf(address(this)) >= waiting[token], "this would use waiting money");
        emit Paid(id, token, amount, to);
    }

    function _send(address token, address to, uint256 amount) private {
        require(to != address(0) && to != address(this), "address not allowed");
        uint256 before = IBalance(token).balanceOf(address(this));
        _call(token, abi.encodeWithSignature("transfer(address,uint256)", to, amount));
        require(IBalance(token).balanceOf(address(this)) + amount == before, "another amount left");
    }

    /// Only whether the call failed is looked at. What the token returned is not: some return nothing, some a wrong "false".
    function _call(address token, bytes memory data) private {
        (bool ok, ) = token.call(data);
        require(ok, "the token refused");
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
