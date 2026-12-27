// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.30;

import "./Lockbox.sol";

// An option, not the design. Nobody has been asked to be a member of the committee.

/// The lockbox, and a committee that can pay out counted money after a long time in which no deposit was counted.
contract LockboxWithRescue is Lockbox {
    address public immutable committee;
    uint256 public immutable silence;
    uint256 public immutable notice;
    uint256 public lastHeard = block.timestamp;
    uint256 public announced;

    event Announced(uint256 opensAfter);

    constructor(
        uint256 x, uint8 v, bytes32 asker_, address[] memory tokens, uint256[] memory limits, uint256 other,
        address committee_, uint256 silence_, uint256 notice_
    ) Lockbox(x, v, asker_, tokens, limits, other) {
        require(committee_ != address(0) && silence_ > 0 && notice_ > 0, "no committee or no wait");
        (committee, silence, notice) = (committee_, silence_, notice_);
    }

    /// Counting a deposit is the sign of life: that order is never older than a day. A payment is none, because its order has no end.
    function _onOrder(bool didCount) internal override {
        require(!opened(), "the rescue has opened");
        if (didCount) lastHeard = block.timestamp;
    }

    /// The committee says, in public, that it will open the lockbox. One deposit counted before then puts it back to sleep.
    function announce() external {
        require(msg.sender == committee, "not the committee");
        require(block.timestamp > lastHeard + silence, "heard from too recently");
        require(announced <= lastHeard + silence, "already announced");
        announced = block.timestamp;
        emit Announced(block.timestamp + notice);
    }

    function opened() public view returns (bool) {
        return announced > lastHeard + silence && block.timestamp > announced + notice;
    }

    /// Pays out counted money, once for each id. A counted deposit that got no token is paid back under its number.
    function rescue(address token, uint64 amount, address to, bytes32 id) external once {
        require(msg.sender == committee, "not the committee");
        require(opened(), "still asleep");
        _pay(token, amount, to, id);
    }
}
