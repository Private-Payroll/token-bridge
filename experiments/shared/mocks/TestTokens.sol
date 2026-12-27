// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.30;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

// Mock tokens for the local tests only. Anyone can mint.

/// A standard ERC-20, as OpenZeppelin publishes it.
contract MockERC20 is ERC20("Mock Token", "MOCK") {
    function mint(address to, uint256 amount) external { _mint(to, amount); }
}

/// A token with one non-standard behaviour at a time.
contract NonStandardERC20 {
    enum Behavior { ReturnsNothing, ReturnsFalse, SilentFailure, FeeOnTransfer, ChargesSender, BlocksRecipient, Reenters }

    Behavior public behavior;
    address public target;
    bytes public reentryData;
    bytes public reentryResult;
    mapping(address => uint256) public balanceOf;

    function mint(address to, uint256 amount) external { balanceOf[to] += amount; }
    function setBalance(address account, uint256 amount) external { balanceOf[account] = amount; }
    function setBehavior(Behavior behavior_, address target_, bytes calldata data_) external { (behavior, target, reentryData, reentryResult) = (behavior_, target_, data_, ""); }

    function transfer(address to, uint256 amount) external { _move(msg.sender, to, amount); _return(); }
    function transferFrom(address from, address to, uint256 amount) external { _move(from, to, amount); _return(); }

    function _move(address from, address to, uint256 amount) private {
        if (behavior == Behavior.SilentFailure) return;
        if (behavior == Behavior.BlocksRecipient) require(to != target);
        if (behavior == Behavior.Reenters) { (, reentryResult) = target.call(reentryData); }
        balanceOf[from] -= behavior == Behavior.ChargesSender ? amount + 1 : amount;
        balanceOf[to] += behavior == Behavior.FeeOnTransfer ? amount - amount / 100 : amount;
    }

    function _return() private view {
        if (behavior == Behavior.ReturnsNothing) assembly { return(0, 0) }
        if (behavior == Behavior.ReturnsFalse || behavior == Behavior.SilentFailure) assembly { mstore(0, 0) return(0, 32) }
        assembly { mstore(0, 1) return(0, 32) }
    }
}

/// An address that rejects native currency.
contract RejectsEther {}
