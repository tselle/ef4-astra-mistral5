'use strict';

const Play = (() => {
  function refresh() {
    if (!G) return;
    const hud = document.getElementById('hud');
    const log = document.getElementById('log');
    const map = WORLD.maps[G.map];
    const facing = World.FACING[G.dir];
    if (hud) {
      hud.replaceChildren(
        make('span', map && map.name ? map.name : G.map, { class: 'hud-place' }),
        ' · ',
        make('span', 'facing ' + facing, { class: 'hud-facing' }),
        ' · ',
        make('span', Game.clock(G.time), { class: 'hud-clock' }),
        ' · ',
        make('span', G.gold + ' gold', { class: 'hud-gold' })
      );
    }
    if (log) {
      log.replaceChildren();
      const lines = Game.lines.slice(-20);
      for (const line of lines) {
        const kind = line && line.kind ? ' ' + line.kind : '';
        const text = line && line.text !== undefined ? line.text : '';
        log.append(make('div', text, { class: 'log-line' + kind }));
      }
      log.scrollTop = log.scrollHeight;
    }
    if (map && !map.overland && typeof View !== 'undefined' && typeof View.draw === 'function') View.draw();
  }

  async function start(isNew) {
    Screens.show('game');
    if (!G) return;
    if (isNew) {
      const mod = WORLD.modules[G.module];
      Game.say(mod.hint);
      refresh();
      await Dialog.tell(mod.name, mod.intro);
      Game.save('auto');
    }
    refresh();
  }

  return { start, refresh };
})();
