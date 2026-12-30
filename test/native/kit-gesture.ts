import type { RenderedRNTree } from "./kit-utils";

export function gesture(tree: RenderedRNTree) {
  const handlers = tree.findAll(n => !!n.props.responder)[0]!.props.responder as Record<string, (e: object, g: object) => unknown>;
  function send(name: string, dx = 0, dy = 0, locationX = 0, locationY = 0) {
    tree.act(() => void handlers[name]!({ nativeEvent: { locationX, locationY } }, { dx, dy, vx: 0, vy: 0 }));
  }
  return {
    start: (x = 0, y = 0) => send("onPanResponderGrant", 0, 0, x, y),
    move: (dx: number, dy = 0) => send("onPanResponderMove", dx, dy),
    end: (dx: number, dy = 0) => send("onPanResponderRelease", dx, dy),
    yield: () => handlers.onPanResponderTerminationRequest!({}, {}),
  };
}
