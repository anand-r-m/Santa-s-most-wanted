import { V, type Json } from '../data/validate';

export interface Inset { top: number; right: number; bottom: number; left: number }

export interface DeliveryConfig {
  interact: { range: number };
  marker: { model: string; scale: number; height: number; bobAmplitude: number; bobSpeed: number; spinSpeed: number; glowColor: string; glowSize: number; glowIntensity: number };
  anim: { hopSeconds: number; hopHeight: number; dropSeconds: number; giftModel: string; giftScale: number; giftStartHeight: number; giftArcHeight: number; chimneyDropDepth: number };
  sparkle: { count: number; color: string; size: number; seconds: number };
  wreath: { radius: number; tube: number; color: string; bowColor: string; height: number };
  offscreen: { count: number; arrowSize: number; insetDesktop: Inset; insetTouch: Inset };
  dawn: { warnSeconds: number; look: DawnLook };
  hud: { cookies: number; stars: number };
  text: {
    dawnLabel: string; giftsLabel: string; wantedLabel: string; plusOne: string; distanceUnit: string;
    prompt: { label: string; key: string };
    fail: { title: string; body: string; retry: string };
    complete: { title: string; timeLeft: string; gifts: string; again: string };
  };
}

/** Colours (and intensity multipliers) the sky lerps to over the last `warnSeconds`. */
export interface DawnLook {
  background: string; backgroundMid: string; fog: string; hemiSky: string; hemiGround: string; moon: string; fill: string;
  moonDir: [number, number, number]; snow: string; flakes: string; windowMul: number;
  hemiMul: number; moonMul: number; fillMul: number;
}

export function parseDelivery(raw: Json, file = 'delivery.json'): DeliveryConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const inset = (x: Json, p: string): Inset => {
    const i = v.obj(x, p);
    return { top: v.num(i.top, `${p}.top`, 0), right: v.num(i.right, `${p}.right`, 0), bottom: v.num(i.bottom, `${p}.bottom`, 0), left: v.num(i.left, `${p}.left`, 0) };
  };
  const i = v.obj(o.interact, 'interact');
  const m = v.obj(o.marker, 'marker');
  const a = v.obj(o.anim, 'anim');
  const s = v.obj(o.sparkle, 'sparkle');
  const w = v.obj(o.wreath, 'wreath');
  const off = v.obj(o.offscreen, 'offscreen');
  const d = v.obj(o.dawn, 'dawn');
  const l = v.obj(d.look, 'dawn.look');
  const h = v.obj(o.hud, 'hud');
  const t = v.obj(o.text, 'text');
  const pr = v.obj(t.prompt, 'text.prompt');
  const fl = v.obj(t.fail, 'text.fail');
  const cp = v.obj(t.complete, 'text.complete');
  return {
    interact: { range: v.num(i.range, 'interact.range', 0.1) },
    marker: {
      model: v.str(m.model, 'marker.model'), scale: v.num(m.scale, 'marker.scale', 0.01), height: v.num(m.height, 'marker.height'),
      bobAmplitude: v.num(m.bobAmplitude, 'marker.bobAmplitude', 0), bobSpeed: v.num(m.bobSpeed, 'marker.bobSpeed', 0),
      spinSpeed: v.num(m.spinSpeed, 'marker.spinSpeed', 0), glowColor: v.color(m.glowColor, 'marker.glowColor'),
      glowSize: v.num(m.glowSize, 'marker.glowSize', 0), glowIntensity: v.num(m.glowIntensity, 'marker.glowIntensity', 0),
    },
    anim: {
      hopSeconds: v.num(a.hopSeconds, 'anim.hopSeconds', 0.01), hopHeight: v.num(a.hopHeight, 'anim.hopHeight', 0),
      dropSeconds: v.num(a.dropSeconds, 'anim.dropSeconds', 0.01), giftModel: v.str(a.giftModel, 'anim.giftModel'),
      giftScale: v.num(a.giftScale, 'anim.giftScale', 0.01), giftStartHeight: v.num(a.giftStartHeight, 'anim.giftStartHeight'),
      giftArcHeight: v.num(a.giftArcHeight, 'anim.giftArcHeight', 0), chimneyDropDepth: v.num(a.chimneyDropDepth, 'anim.chimneyDropDepth', 0),
    },
    sparkle: { count: v.num(s.count, 'sparkle.count', 1), color: v.color(s.color, 'sparkle.color'), size: v.num(s.size, 'sparkle.size', 0.01), seconds: v.num(s.seconds, 'sparkle.seconds', 0.1) },
    wreath: {
      radius: v.num(w.radius, 'wreath.radius', 0.01), tube: v.num(w.tube, 'wreath.tube', 0.01), color: v.color(w.color, 'wreath.color'),
      bowColor: v.color(w.bowColor, 'wreath.bowColor'), height: v.num(w.height, 'wreath.height', 0, 1),
    },
    offscreen: {
      count: v.num(off.count, 'offscreen.count', 0), arrowSize: v.num(off.arrowSize, 'offscreen.arrowSize', 8),
      insetDesktop: inset(off.insetDesktop, 'offscreen.insetDesktop'), insetTouch: inset(off.insetTouch, 'offscreen.insetTouch'),
    },
    dawn: {
      warnSeconds: v.num(d.warnSeconds, 'dawn.warnSeconds', 1),
      look: {
        background: v.color(l.background, 'dawn.look.background'), backgroundMid: v.color(l.backgroundMid, 'dawn.look.backgroundMid'),
        moonDir: v.vec3(l.moonDir, 'dawn.look.moonDir'), snow: v.color(l.snow, 'dawn.look.snow'), flakes: v.color(l.flakes, 'dawn.look.flakes'),
        windowMul: v.num(l.windowMul, 'dawn.look.windowMul', 0, 1), fog: v.color(l.fog, 'dawn.look.fog'),
        hemiSky: v.color(l.hemiSky, 'dawn.look.hemiSky'), hemiGround: v.color(l.hemiGround, 'dawn.look.hemiGround'),
        moon: v.color(l.moon, 'dawn.look.moon'), fill: v.color(l.fill, 'dawn.look.fill'),
        hemiMul: v.num(l.hemiMul, 'dawn.look.hemiMul', 0), moonMul: v.num(l.moonMul, 'dawn.look.moonMul', 0), fillMul: v.num(l.fillMul, 'dawn.look.fillMul', 0),
      },
    },
    hud: { cookies: v.num(h.cookies, 'hud.cookies', 1), stars: v.num(h.stars, 'hud.stars', 1) },
    text: {
      dawnLabel: v.str(t.dawnLabel, 'text.dawnLabel'), giftsLabel: v.str(t.giftsLabel, 'text.giftsLabel'),
      wantedLabel: v.str(t.wantedLabel, 'text.wantedLabel'), plusOne: v.str(t.plusOne, 'text.plusOne'),
      distanceUnit: v.str(t.distanceUnit, 'text.distanceUnit'),
      prompt: { label: v.str(pr.label, 'text.prompt.label'), key: v.str(pr.key, 'text.prompt.key') },
      fail: { title: v.str(fl.title, 'text.fail.title'), body: v.str(fl.body, 'text.fail.body'), retry: v.str(fl.retry, 'text.fail.retry') },
      complete: {
        title: v.str(cp.title, 'text.complete.title'), timeLeft: v.str(cp.timeLeft, 'text.complete.timeLeft'),
        gifts: v.str(cp.gifts, 'text.complete.gifts'), again: v.str(cp.again, 'text.complete.again'),
      },
    },
  };
}
