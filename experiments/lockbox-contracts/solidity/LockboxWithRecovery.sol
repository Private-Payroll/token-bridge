// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.30;

import "./Lockbox.sol";

// Research code, as Lockbox.sol. An optional extension, not part of the base design.

/// The lockbox with inactivity recovery: a committee can pay out credited funds after a long time in which no deposit was credited.
contract LockboxWithRecovery is Lockbox {
    address public immutable committee;
    uint256 public immutable inactivityPeriod;
    uint256 public immutable noticePeriod;
    uint256 public lastActivity = block.timestamp;
    uint256 public announcedAt;

    event RecoveryAnnounced(uint256 opensAfter);

    constructor(
        uint256 x, uint8 v, bytes32 requester_, address[] memory tokens, uint256[] memory limits, uint256 defaultLimit_,
        address committee_, uint256 inactivityPeriod_, uint256 noticePeriod_
    ) Lockbox(x, v, requester_, tokens, limits, defaultLimit_) {
        require(committee_ != address(0) && inactivityPeriod_ > 0 && noticePeriod_ > 0, "invalid recovery settings");
        (committee, inactivityPeriod, noticePeriod) = (committee_, inactivityPeriod_, noticePeriod_);
    }

    /// Only a credited deposit counts as activity: its order is never older than a day. A payment does not, because its order has no deadline.
    function _onOrder(bool didCredit) internal override {
        require(!recoveryOpen(), "recovery is open");
        if (didCredit) lastActivity = block.timestamp;
    }

    /// Announces, in public, that recovery will open. One deposit credited before then cancels it.
    function announceRecovery() external {
        require(msg.sender == committee, "caller is not the committee");
        require(block.timestamp > lastActivity + inactivityPeriod, "still active");
        require(announcedAt <= lastActivity + inactivityPeriod, "already announced");
        announcedAt = block.timestamp;
        emit RecoveryAnnounced(block.timestamp + noticePeriod);
    }

    function recoveryOpen() public view returns (bool) {
        return announcedAt > lastActivity + inactivityPeriod && block.timestamp > announcedAt + noticePeriod;
    }

    /// Pays out credited funds, once for each id: a withdrawal's id, or the deposit id of a credited deposit that was never minted.
    function recover(address token, uint64 amount, address destination, bytes32 id) external nonReentrant {
        require(msg.sender == committee, "caller is not the committee");
        require(recoveryOpen(), "recovery is not open");
        _pay(token, amount, destination, id);
    }
}
