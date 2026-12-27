// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.30;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

// Tokens for the local run only. Anybody can make as many as they like.

/// An ordinary token, as OpenZeppelin publishes it.
contract PlainToken is ERC20("Plain", "PLN") {
    function mint(address to, uint256 amount) external { _mint(to, amount); }
}

/// A token that misbehaves in one way at a time.
contract OddToken {
    enum Way { returnsNothing, returnsFalse, movesNothing, takesCut, chargesSender, refusesTo, callsBack }

    Way public way;
    address public target;
    bytes public data;
    bytes public said;
    mapping(address => uint256) public balanceOf;

    function mint(address to, uint256 amount) external { balanceOf[to] += amount; }
    function shrink(address who, uint256 left) external { balanceOf[who] = left; }
    function behave(Way way_, address target_, bytes calldata data_) external { (way, target, data, said) = (way_, target_, data_, ""); }

    function transfer(address to, uint256 amount) external { _move(msg.sender, to, amount); _answer(); }
    function transferFrom(address from, address to, uint256 amount) external { _move(from, to, amount); _answer(); }

    function _move(address from, address to, uint256 amount) private {
        if (way == Way.movesNothing) return;
        if (way == Way.refusesTo) require(to != target);
        if (way == Way.callsBack) { (, said) = target.call(data); }
        balanceOf[from] -= way == Way.chargesSender ? amount + 1 : amount;
        balanceOf[to] += way == Way.takesCut ? amount - amount / 100 : amount;
    }

    function _answer() private view {
        if (way == Way.returnsNothing) assembly { return(0, 0) }
        if (way == Way.returnsFalse || way == Way.movesNothing) assembly { mstore(0, 0) return(0, 32) }
        assembly { mstore(0, 1) return(0, 32) }
    }
}

/// An address that takes no coin.
contract TakesNothing {}
