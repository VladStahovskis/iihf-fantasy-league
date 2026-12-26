type Listener<T> = (payload: T) => void

export class EventBus<Events extends object> {
  private listeners: { [K in keyof Events]?: Set<Listener<Events[K]>> } = Object.create(null)

  on<K extends keyof Events>(name: K, listener: Listener<Events[K]>) {
    const group = this.listeners[name] ??= new Set<Listener<Events[K]>>()
    group.add(listener)
    return () => { group.delete(listener) }
  }

  emit<K extends keyof Events>(name: K, payload: Events[K]) {
    // Subscription changes take effect on the next emission.
    const group = this.listeners[name]
    if (group) for (const listener of [...group]) listener(payload)
  }
}
