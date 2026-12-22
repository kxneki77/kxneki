// A simple player: steer to the centre, park what is close, push through the cat.
// Plays behind the title screen and proves that every set can be won.
import { target } from './sim.js';

export function robot(s) {
  const off = s.x + (s.vx + s.px) * 0.12 - 200;
  const near = target(s);
  const close = near && Math.hypot(near.x - s.x, near.y - s.y) < 115;
  const late = (s.length - s.y) / s.walk > (s.total - s.time) - 6;
  const k = s.boss.on ? (!s.boss.wave && s.focus > 14) || (s.focus > 30 && !s.onPath)
    : (s.touching && s.focus > 25) || (late && s.focus > 45) || s.focus > 97;
  return {
    steer: Math.max(-1, Math.min(1, -off / 14)),
    k,
    x: !!(close && s.jar.length < 3 && s.parkWait <= 0),
  };
}
