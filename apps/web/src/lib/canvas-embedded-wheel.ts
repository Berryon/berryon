interface EmbeddedWheelElement {
  scrollTop: number;
  scrollLeft: number;
  scrollHeight: number;
  clientHeight: number;
  scrollWidth: number;
  clientWidth: number;
}

interface EmbeddedWheelInput {
  deltaX: number;
  deltaY: number;
  ctrlKey: boolean;
  metaKey: boolean;
  interactive: boolean;
}

interface EmbeddedWheelDecision {
  shouldPreventDefault: boolean;
  shouldStopPropagation: boolean;
}

const SCROLL_EDGE_EPSILON = 1;

function canScrollVertically(element: EmbeddedWheelElement, deltaY: number) {
  if (deltaY > 0) {
    return element.scrollTop + element.clientHeight < element.scrollHeight - SCROLL_EDGE_EPSILON;
  }
  if (deltaY < 0) {
    return element.scrollTop > SCROLL_EDGE_EPSILON;
  }
  return false;
}

function canScrollHorizontally(element: EmbeddedWheelElement, deltaX: number) {
  if (deltaX > 0) {
    return element.scrollLeft + element.clientWidth < element.scrollWidth - SCROLL_EDGE_EPSILON;
  }
  if (deltaX < 0) {
    return element.scrollLeft > SCROLL_EDGE_EPSILON;
  }
  return false;
}

export function getEmbeddedCanvasWheelDecision(
  element: EmbeddedWheelElement,
  input: EmbeddedWheelInput,
): EmbeddedWheelDecision {
  const shouldPreventDefault = input.ctrlKey || input.metaKey || Math.abs(input.deltaX) > 0;

  if (!input.interactive) {
    return { shouldPreventDefault, shouldStopPropagation: false };
  }

  if (input.ctrlKey || input.metaKey) {
    return { shouldPreventDefault, shouldStopPropagation: true };
  }

  return {
    shouldPreventDefault,
    shouldStopPropagation:
      canScrollVertically(element, input.deltaY) || canScrollHorizontally(element, input.deltaX),
  };
}

export function handleEmbeddedCanvasWheel(
  element: EmbeddedWheelElement,
  event: WheelEvent,
  options: { interactive: boolean },
) {
  const decision = getEmbeddedCanvasWheelDecision(element, {
    deltaX: event.deltaX,
    deltaY: event.deltaY,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    interactive: options.interactive,
  });

  if (decision.shouldPreventDefault) {
    event.preventDefault();
  }
  if (decision.shouldStopPropagation) {
    event.stopPropagation();
  }
}
