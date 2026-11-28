// HTN_TPNoRegenState の検証（計算系の例）
// node .claude/skills/mz-core-verify/examples/verify_tp_no_regen_state.cjs

'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createCoreEnv, stubs, data, codes } = require('../scripts/mz_core_env.cjs');

const PLUGIN = 'my_plugins/HTN_TPNoRegenState/HTN_TPNoRegenState.js';
const DEATH = 1;
const NO_REGEN = 2;
const NO_REGEN_SKILL_OK = 3;
const PLAIN = 4;
const POTION = 1;
const TP_SKILL = 1;

/**
 * 敵 2 体（使用者と対象）が戦闘中の環境を作る
 * 戦闘の進行（BattleManager）は使わず、Game_Action.apply とログの表示処理だけを実物で動かす
 *
 * @param {object} [parameters] プラグインパラメータの上書き
 * @returns {object} 実行環境と敵
 */
function setup(parameters = {}) {
  const env = createCoreEnv({
    // 代用しない: TP の増減、ステート、行動の効果、ログへの追加
    classes: [
      'TextManager', 'Game_Item', 'Game_Action', 'Game_ActionResult',
      'Game_BattlerBase', 'Game_Battler', 'Game_Enemy', 'Window_BattleLog',
    ],
    // 代用する: 描画（Window_Base）、パーティと一時データ
    prelude: 'function Window_Base() {}',
    globals: {
      $gameParty: { inBattle: () => true },
      $gameTemp: stubs.recorder(),
    },
    pluginParameters: {
      HTN_TPNoRegenState: {
        ItemRecover: false,
        SkillRecover: false,
        RecoverBlockedMessage: '%1の%2を回復できない！',
        ...parameters,
      },
    },
    database: {
      $dataSystem: data.system(),
      $dataStates: [
        null,
        data.state({ id: DEATH, name: '戦闘不能', priority: 100 }),
        data.state({ id: NO_REGEN, name: '無気力', priority: 60, note: '<TPNoRegenState>' }),
        data.state({
          id: NO_REGEN_SKILL_OK, name: '集中', priority: 40,
          note: '<TPNoRegenState>\n<TPNoRegenState_SkillRecover: true>\n<TPNoRegenState_RecoverBlockedMessage: %1のやる気は上がらなかった！>',
        }),
        data.state({ id: PLAIN, name: 'タグ無し' }),
      ],
      $dataItems: [null, data.item({ id: POTION, name: 'TP薬', effects: [{ code: codes.EFFECT_GAIN_TP, dataId: 0, value1: 20, value2: 0 }] })],
      $dataSkills: [null, data.skill({ id: TP_SKILL, name: '気合', scope: 1, tpGain: 10, effects: [{ code: codes.EFFECT_GAIN_TP, dataId: 0, value1: 20, value2: 0 }] })],
      $dataEnemies: [null, data.enemy({ id: 1, name: 'スライム' })],
    },
  });
  env.loadPlugin(PLUGIN);

  const { Game_Enemy, Game_Action } = env.context;
  const user = new Game_Enemy(1, 0, 0);
  const target = new Game_Enemy(1, 0, 0);
  env.context.$gameTroop = { members: () => [user, target] };
  user.setTp(0);
  target.setTp(10);

  const useItem = (kind, id, subject = user, to = target) => {
    const action = new Game_Action(subject);
    if (kind === 'item') {
      action.setItem(id);
    } else {
      action.setSkill(id);
    }

    action.apply(to);
  };
  const battleLog = (battler) => {
    const log = env.instance('Window_BattleLog', { _methods: [] });
    log.displayTpDamage(battler);

    return log._methods.filter((method) => method.name === 'addText').map((method) => method.params[0]);
  };

  return { env, user, target, useItem, battleLog };
}

test('タグの無いステートでは、被ダメージとアイテムで TP が増える', () => {
  const { target, useItem, battleLog } = setup();
  target.addState(PLAIN);

  target.chargeTpByDamage(0.5);
  assert.equal(target.tp, 35);

  useItem('item', POTION);
  assert.equal(target.tp, 55);
  assert.deepEqual(battleLog(target), ['スライムのＴＰが 20 増えた！']);
});

test('タグ付きステート中は、被ダメージと TP 再生率による増加が止まり、減少は通る', () => {
  const { env, target } = setup();
  target.addState(NO_REGEN);

  target.chargeTpByDamage(0.5);
  assert.equal(target.tp, 10);

  // TP 再生率（特徴）はステートの traits から読むので、実行時にデータを差し替える
  env.context.$dataStates[NO_REGEN].traits = env.toContext([{ code: codes.TRAIT_XPARAM, dataId: 9, value: 0.1 }]);
  target.regenerateTp();
  assert.equal(target.tp, 10, 'TP 再生率 +10% でも増えない');

  env.context.$dataStates[NO_REGEN].traits = env.toContext([{ code: codes.TRAIT_XPARAM, dataId: 9, value: -0.05 }]);
  target.regenerateTp();
  assert.equal(target.tp, 5, 'README のとおり TP 再生率 -5% で 5 減る');
});

test('アイテムの「TP増加」は既定で止まり、増加の文言の代わりに無効メッセージが出る', () => {
  const { target, useItem, battleLog } = setup();
  target.addState(NO_REGEN);

  useItem('item', POTION);
  assert.equal(target.tp, 10);
  assert.equal(target.result().tpDamage, 0);
  assert.deepEqual(battleLog(target), ['スライムのＴＰを回復できない！']);

  // 次の行動で結果が消えた後の被ダメージに、アイテム由来の扱いが残らない
  target.clearResult();
  target.chargeTpByDamage(0.5);
  assert.equal(target.tp, 10);
  assert.deepEqual(battleLog(target), [], 'アイテムを使っていないので無効メッセージは出ない');
});

test('ItemRecover が true なら、アイテムの「TP増加」は通る', () => {
  const { target, useItem, battleLog } = setup({ ItemRecover: true });
  target.addState(NO_REGEN);

  useItem('item', POTION);
  assert.equal(target.tp, 30);
  assert.deepEqual(battleLog(target), ['スライムのＴＰが 20 増えた！']);
});

test('ステートのタグがパラメータを上書きする（スキルは許可、アイテムは独自の文言で止める）', () => {
  const { target, useItem, battleLog } = setup();
  target.addState(NO_REGEN_SKILL_OK);

  useItem('skill', TP_SKILL);
  assert.equal(target.tp, 30);

  useItem('item', POTION);
  assert.equal(target.tp, 30);
  assert.deepEqual(battleLog(target), ['スライムのやる気は上がらなかった！']);
});

test('タグ付きステートが複数あると、優先度の高いステートのタグを使う', () => {
  const { target, useItem } = setup();
  target.addState(NO_REGEN_SKILL_OK);
  target.addState(NO_REGEN);

  useItem('skill', TP_SKILL);
  assert.equal(target.tp, 10, '優先度 60 のステートにはスキル許可のタグが無い');

  target.removeState(NO_REGEN);
  useItem('skill', TP_SKILL);
  assert.equal(target.tp, 30, '外れた後は優先度 40 のステートのタグを使う');
});

test('使用者の得TP（スキルの「TP獲得」）は、SkillRecover の許可に関わらず止まる', () => {
  const { user, target, useItem } = setup({ SkillRecover: true });
  user.addState(NO_REGEN);

  useItem('skill', TP_SKILL, user, target);
  assert.equal(target.tp, 30, '対象への「TP増加」は許可どおり通る');
  assert.equal(user.tp, 0, '使用者の得TP 10 は増えない');
});

test('ステートが外れると、TP がまた増える', () => {
  const { target } = setup();
  target.addState(NO_REGEN);
  target.gainTp(20);
  assert.equal(target.tp, 10);

  target.removeState(NO_REGEN);
  target.gainTp(20);
  assert.equal(target.tp, 30);
});
