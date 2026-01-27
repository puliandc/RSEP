export class EventBus {
    constructor() {
        this.listeners = new Map();
    }

    on(type, callback) {
        if (!this.listeners.has(type)) {
            this.listeners.set(type, []);
        }
        this.listeners.get(type).push(callback);
    }

    off(type, callback) {
        if (!this.listeners.has(type)) return;
        const list = this.listeners.get(type);
        const index = list.indexOf(callback);
        if (index !== -1) {
            list.splice(index, 1);
        }
    }

    emit(type, data) {
        if (!this.listeners.has(type)) return;
        const list = this.listeners.get(type);
        for (const callback of [...list]) {
            callback(data);
        }
    }
}
