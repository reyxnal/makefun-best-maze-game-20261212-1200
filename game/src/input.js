// Keyboard and mouse: WASD/arrows step at once, a click pathfinds to that cell,
// number keys pick tools, and R/P/M/H restart, pause, mute and help.
const KEY_DIRECTIONS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};

export function attachInput(canvas, handlers) {
  const held = new Set();
  window.addEventListener('keydown', (event) => {
    handlers.anyGesture();
    const direction = KEY_DIRECTIONS[event.code];
    if (direction) {
      event.preventDefault();
      if (!held.has(direction)) {
        held.add(direction);
        handlers.directionPressed(direction);
      }
      return;
    }
    if (event.repeat) return;
    if (event.code === 'Digit1') handlers.toolChosen('bridge');
    else if (event.code === 'Digit2') handlers.toolChosen('chalk');
    else if (event.code === 'Digit3') handlers.toolChosen('compass');
    else if (event.code === 'Digit4') handlers.toolChosen('tidebell');
    else if (event.code === 'KeyQ') handlers.toolCycled();
    else if (event.code === 'KeyE' || event.code === 'Space') { event.preventDefault(); handlers.toolUsed(); }
    else if (event.code === 'KeyR') handlers.restart();
    else if (event.code === 'KeyP' || event.code === 'Escape') handlers.pauseToggled();
    else if (event.code === 'KeyM') handlers.muteToggled();
    else if (event.code === 'KeyH') handlers.helpToggled();
    else if (event.code === 'Enter') handlers.confirm();
    else if (event.code === 'KeyC') handlers.modeChosen('campaign');
    else if (event.code === 'KeyN') handlers.modeChosen('endless');
    else if (event.code === 'KeyY') handlers.modeChosen('daily');
  });
  window.addEventListener('keyup', (event) => {
    const direction = KEY_DIRECTIONS[event.code];
    if (direction) {
      held.delete(direction);
      handlers.directionReleased(direction, [...held].pop() || null);
    }
  });
  canvas.addEventListener('pointerdown', (event) => {
    handlers.anyGesture();
    const rect = canvas.getBoundingClientRect();
    // The canvas letterboxes the 1280x720 stage; undo that scale and offset.
    const scale = Math.min(rect.width / 1280, rect.height / 720);
    const offsetX = (rect.width - 1280 * scale) / 2;
    const offsetY = (rect.height - 720 * scale) / 2;
    const x = (event.clientX - rect.left - offsetX) / scale;
    const y = (event.clientY - rect.top - offsetY) / scale;
    handlers.stageClicked(x, y);
  });
}
