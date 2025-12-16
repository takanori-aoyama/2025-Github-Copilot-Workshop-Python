let timerId = null;

self.onmessage = (event) => {
  const { type, interval = 250 } = event.data || {};
  if (type === "start") {
    if (timerId) clearInterval(timerId);
    timerId = setInterval(() => {
      self.postMessage({ type: "tick", now: Date.now() });
    }, interval);
  }
  if (type === "stop") {
    if (timerId) clearInterval(timerId);
    timerId = null;
  }
};
