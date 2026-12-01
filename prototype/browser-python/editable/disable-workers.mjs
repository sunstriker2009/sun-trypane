export function disableNestedWorkers() {
  for (const name of ['Worker', 'SharedWorker', 'importScripts']) {
    let object = globalThis;
    while (object) {
      const descriptor = Object.getOwnPropertyDescriptor(object, name);
      if (descriptor?.configurable) delete object[name];
      object = Object.getPrototypeOf(object);
    }
    Object.defineProperty(globalThis, name, { value: undefined, writable: false, configurable: false });
  }
}
