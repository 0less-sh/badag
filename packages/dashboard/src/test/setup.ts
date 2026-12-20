import { cleanup } from "@testing-library/react";
import { afterEach } from "vite-plus/test";

declare global {
    var __UI_SDK_STRICT__: boolean | undefined;
}

globalThis.__UI_SDK_STRICT__ = true;

HTMLElement.prototype.showPopover = function showPopover() {
    // jsdom lacks the popover API; component behavior only needs a no-op.
};

HTMLElement.prototype.hidePopover = function hidePopover() {
    // jsdom lacks the popover API; component behavior only needs a no-op.
};

Element.prototype.getAnimations = () => [];

Element.prototype.scrollIntoView = function scrollIntoView() {
    // jsdom has no layout, so scrolling is a no-op.
};

Element.prototype.checkVisibility = () => true;

// SAFETY: jsdom has no layout engine, so components only need an empty rect list.
const emptyRects: DOMRectList = Object.assign([], {
    item: () => null,
});

Element.prototype.getClientRects = () => emptyRects;

document.elementFromPoint = () => null;

document.elementsFromPoint = () => [];

globalThis.ResizeObserver ??= class {
    observe() {
        // jsdom has no layout; observations are no-ops.
    }

    unobserve() {
        // jsdom has no layout; observations are no-ops.
    }

    disconnect() {
        // jsdom has no layout; observations are no-ops.
    }
};

document.head.append(
    Object.assign(document.createElement("style"), {
        textContent: "[popover] { display: block !important }",
    })
);

afterEach(cleanup);
