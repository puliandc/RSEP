# EVENT SYSTEM KNOWLEDGE BASE

**Generated:** 2025-01-28
**Scope:** Pub-sub event infrastructure for decoupled communication

## OVERVIEW
Lightweight event-driven architecture using pub-sub pattern. EventBus enables loose coupling between systems (TurnSystem, Renderer, ToastManager, AnimationManager, ClassSystem).

## STRUCTURE
```
js/core/
├── EventBus.js     # Pub-sub implementation (30 lines)
└── EventTypes.js   # Event type constants (10 lines)
```

## WHERE TO LOOK

| Component | Event Type | Usage |
|-----------|-------------|--------|
| TurnSystem | Emits TOAST_SHOW, FX_ADD, DICE_ASSIGNED, ATTACK_SUCCESS | Validation errors, combat effects |
| ClassSystem | Emits TOAST_SHOW, FX_ADD | Skill notifications |
| ToastManager | Subscribes TOAST_SHOW | Displays messages |
| AnimationManager | Subscribes FX_ADD | Renders animations |

## CONVENTIONS

### Event Types
Defined in EventTypes.js:
```javascript
export const EventTypes = {
    TOAST_SHOW: 'TOAST_SHOW',           // { message, type }
    FX_ADD: 'FX_ADD',                 // { type, x, y, color, duration, velocity, onComplete }
    DICE_ASSIGNED: 'DICE_ASSIGNED',     // { slotKey, dieId }
    ATTACK_SUCCESS: 'ATTACK_SUCCESS',     // Data payload
    TURN_STARTED: 'TURN_STARTED',         // Data payload
    TURN_ENDED: 'TURN_ENDED',           // Data payload
    PHASE_CHANGED: 'PHASE_CHANGED'       // Currently unused
};
```

### Subscription Pattern
```javascript
constructor(eventBus) {
    if (eventBus) {
        eventBus.on('EVENT_TYPE', callback);
    }
}
```

### Emission Pattern
```javascript
if (this.eventBus) {
    this.eventBus.emit('EVENT_TYPE', { data });
}
```

### Event Data Payloads

**TOAST_SHOW:**
```javascript
{
    message: string,      // Display text
    type: 'info'|'success'|'warning'|'error'|'special'
}
```

**FX_ADD:**
```javascript
{
    type: 'text'|'burst'|'slash'|'monster_move_step',
    x: number,
    y: number,
    color?: string,
    text?: string,
    duration?: number,
    velocity?: { x: number, y: number },
    onComplete?: function
}
```

## ANTI-PATTERNS (THIS PROJECT)

### Defensive Programming
- **❌ Conditional emission** - `if (this.eventBus) { this.eventBus.emit(...) }` everywhere
- **❌ No required EventBus** - Optional dependency allows silent failures

### Event Scattering
Events are defined in EventTypes.js but emitted throughout codebase without centralization:
- Turn logic emits TOAST_SHOW for validation errors
- UI emits TOAST_SHOW for game state notifications
- ClassSystem emits TOAST_SHOW for skill notifications
- No single place to see all event flows

## UNIQUE STYLES

### Toast Message Types
Type determines color and icon:
- **'info'**: Gray background, informational messages
- **'success'**: Green tint, positive feedback
- **'warning'**: Orange/yellow tint, validation errors
- **'error'**: Red tint, critical errors
- **'special'**: Purple/gold tint, skill effects

### Effect Types
**Text Effects:**
- Damage numbers (floating "-1", "+3")
- Value changes (green "+2" on attribute increase)

**Burst Effects:**
- Combat impacts (red/gold circles)
- Skill activations

**Slash Effects:**
- Attack animations (rotating blade icons)

**Move Effects:**
- Monster movement interpolation with callbacks

### Animation Callback Pattern
Monster movement uses onComplete callback:
```javascript
this.eventBus.emit('FX_ADD', {
    type: 'monster_move_step',
    duration: 150,
    updateCallback: (progress) => {
        // Interpolate position
    },
    onComplete: () => {
        // Snap to final position
    }
});
```

## NOTES

### EventBus Implementation
Simple Map-based storage:
```javascript
listeners = new Map();

on(type, callback) {
    if (!this.listeners.has(type)) {
        this.listeners.set(type, []);
    }
    this.listeners.get(type).push(callback);
}

emit(type, data) {
    if (!this.listeners.has(type)) return;
    const list = this.listeners.get(type);
    for (const callback of [...list]) {  // Copy array for safety
        callback(data);
    }
}
```

### Event Flow Examples

**Turn → Animation:**
1. TurnSystem assigns die → `this.eventBus.emit('DICE_ASSIGNED', ...)`
2. AnimationManager receives → Creates text floating animation "+2"
3. Renderer draws → AnimationManager.render() displays floating text

**Turn → Toast:**
1. TurnSystem validation fails → `this.eventBus.emit('TOAST_SHOW', { message: '...', type: 'warning' })`
2. ToastManager receives → Creates toast notification
3. Renderer draws → ToastManager.render() displays message

**ClassSystem → Effects:**
1. Player activates skill → `this.eventBus.emit('FX_ADD', { type: 'burst', ... })`
2. AnimationManager receives → Creates burst animation
3. Renderer draws → AnimationManager.render() displays burst
