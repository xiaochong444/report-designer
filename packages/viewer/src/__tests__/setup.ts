// jsdom 没有 canvas 实现，调用 getContext 会打印 not-implemented 噪声。
// 这里静默返回 null，让 viewer 的文本度量器退回 core 的启发式实现，保证测试结果确定。
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
}
