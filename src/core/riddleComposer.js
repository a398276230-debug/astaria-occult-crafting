'use strict';

const { aocClamp } = require('../versioning.js');
const { getDisciplineShell } = require('./occultLexicon.js');

const INVERSION_PHRASE_MAP = {
  '丰饶': '虚妄饱腹',
  '祝圣': '褪去赐福',
  '恩典': '逆转祝祷',
  '清醒': '微醺失神',
  '铭记': '擦拭近时杂念',
  '恒念': '淡化执念',
  '忠贞': '游移离心',
  '安宁': '隐秘躁动',
  '安眠': '无梦长醒',
  '好梦': '失眠醒觉',
  '重逢': '擦肩错身',
  '地火': '冷烬蛰伏',
  '熔炼': '寒凝返铸',
  '严寒': '干烈霜灼',
  '凝晶': '松解溃散',
  '封存': '解封泄溢',
  '指路': '迷障错途',
  '破隐': '隐匿身形',
  '驱魔': '招引微影',
  '辟毒': '以毒攻晦',
  '苏生': '暂滞生机',
  '庇护': '暴露破绽',
  '顺风': '逆流滞空',
  '甘甜': '清苦回甘',
  '芬芳': '淡褪余香',
  '守时': '缓滞时感',
  '倒影': '匿迹藏影',
  '思念': '隔绝窥探'
};

const LUMINARY_COLOR_PALETTE = {
  sun: { name: '炽金明辉', hex: '#d49a3a' },
  mars: { name: '绯红赤焰', hex: '#c84b31' },
  venus: { name: '琥珀暮霞', hex: '#b97a63' },
  moon: { name: '皎银霜辉', hex: '#9fb4c7' },
  mercury: { name: '澄青汞光', hex: '#5f9ea0' },
  jupiter: { name: '苍翠生辉', hex: '#5e9668' },
  saturn: { name: '寒铅幽紫', hex: '#7a6c8e' }
};

function sanitizeNoStatNumbers(text) {
  return String(text || '')
    .replace(/[+-]?\s*\d+\s*[%％]/g, '些许')
    .replace(/[+-]\s*\d+\s*(?:点|级|层|秒|回合|HP|MP|SP|DC)/gi, '若干')
    .replace(/\b\d*d\d+\b/gi, '机缘')
    .replace(/(?:攻击力|防御力|护甲|生命|魔力|精力|伤害|暴击)\s*[+-]\s*\d+/g, '气机微变');
}

function invertKeyword(word) {
  const w = String(word || '').trim();
  if (!w) return '暗面回响';
  if (INVERSION_PHRASE_MAP[w]) return INVERSION_PHRASE_MAP[w];
  return '逆转「' + w + '」之影';
}

function collectAspectThemes(reaction) {
  const rawWords = [];
  const entries = reaction.entries || [];
  for (let i = 0; i < entries.length; i++) {
    const p = entries[i].item.profile;
    if (!p) continue;
    if (Array.isArray(p.aspectKeywords)) {
      for (let j = 0; j < p.aspectKeywords.length; j++) {
        if (p.aspectKeywords[j] && rawWords.indexOf(p.aspectKeywords[j]) < 0) {
          rawWords.push(p.aspectKeywords[j]);
        }
      }
    }
    if (p.essenceHead && rawWords.indexOf(p.essenceHead) < 0) {
      rawWords.push(p.essenceHead);
    }
  }

  if (rawWords.length === 0) {
    return ['秘性沉凝', '器韵初成'];
  }

  if (reaction.flags && reaction.flags.isInverted) {
    return rawWords.slice(0, 4).map(invertKeyword);
  }
  return rawWords.slice(0, 4);
}

function describeVesselVisual(reaction, options) {
  const discId = reaction.discipline ? reaction.discipline.id : 'alchemy';
  const flags = reaction.flags || {};
  const temp = reaction.field ? reaction.field.avgTemp : (reaction.polarity ? reaction.polarity.avgHeat : 0);
  const isOilSolvent = discId === 'alchemy' && options && options.alchemySolvent === 'oil';
  const vesselPlace = discId === 'forging'
    ? '砧火中'
    : (discId === 'cooking' ? '锅中' : (discId === 'tailoring' ? '绷面上' : '釜中'));

  if (flags.isCookingTaboo) {
    return '锅中汤汁泛起诡异的墨紫冷泡，蒸气带着刺鼻苦涩与寒意，宛如禁忌阴影在汤面翻卷';
  }
  if (flags.isThermalClash) {
    return vesselPlace + '冷焰与霜雾剧烈冲撞，壁面发出细密的脆响与爆裂火星，气机躁烈难驯';
  }
  if (flags.isThermalSublimated) {
    return '柔润灵媒化作桥梁托住冰火两极，' + vesselPlace + '浮起半澄半炽的双色光环，静极而生威';
  }
  if (reaction.polarization) {
    return vesselPlace + '单极星韵炽盛欲溢，' + reaction.polarization.name + '的锐烈光痕几乎吞没其余杂色，器壁嗡鸣紧绷';
  }
  if (flags.hasOverload) {
    return '过载的同源星力在器皿深处呼啸堆叠，炉壁嗡鸣震颤，光晕刺目欲溢';
  }
  if (flags.isInverted) {
    return vesselPlace + '浮起一层暗银镜膜，原本升腾的光色悄然倒卷沉入器底，映出与常理相反的幽微倒影';
  }
  if (flags.isDryStagnant) {
    return '器底干涩焦鸣，结晶与灰屑彼此排斥凝滞，似缺一缕灵液牵引成流';
  }
  if (reaction.directedSubstate && reaction.directedSubstate.id === 'cold-core-fire') {
    return vesselPlace + '外层冷髓稳稳锁住内里奔涌的炽芒，寒壳之下隐闻闷雷蓄势';
  }
  if (reaction.directedSubstate && reaction.directedSubstate.id === 'quench-shatter') {
    return vesselPlace + '炽红底材骤遇极寒侵袭，白雾轰然蒸腾，器表凝出锋锐而危险的冰裂细纹';
  }

  if (discId === 'forging') {
    if (temp >= 1.4) return '炉火吐出致密的金赤长舌，金属胚体泛起匀称的熔纹，敲击间回声清越沉厚';
    if (temp <= -1.0) return '寒淬水雾在胚体表面凝出细密霜纹，冷光内敛，刃脊似有月色流走';
    return '砧台火色温润沉稳，铁髓与星辉在锤息间缓慢咬合，渐渐现出凝练纹理';
  }
  if (discId === 'cooking') {
    if (temp >= 1.2) return '汤锅滚起细密金泡，焦香与草木辛韵随热气扶摇直上，令周遭空气微醺暖融';
    if (temp <= -0.8) return '清汤表面浮着一层薄如晨露的冷香雾气，色泽澄明剔透，令人心神一静';
    return '锅中沸腾匀称柔和，草木与果蜜的余香交织回环，化作温润不散的氤氲气雾';
  }
  if (discId === 'tailoring') {
    if (temp >= 1.2) return '织梭穿梭间丝缕泛起微暖辉泽，针脚密实而暗藏锋芒，布面似有流火轻拂';
    if (temp <= -0.8) return '丝线在冷光下显出银霜般柔滑的垂坠感，经纬交错处几乎吸尽周遭杂音';
    return '经纬线在梭影中轻柔贴合，料面流转着内敛而匀称的微光，触感温顺服帖';
  }

  if (isOilSolvent) {
    if (temp >= 1.4) return '釜中秘油泛起浓稠琥珀热纹，赤金油晕沿玻壁缓慢攀升，散出温厚而隐锐的脂香';
    if (temp <= -1.0) return '釜中冷油凝出绸缎般的银霜油膜，寒意沉于脂底，微光蛰伏无声';
    return '釜内油相溶媒缓慢旋流，琥珀脂光将诸材秘性温润裹挟，气机绵密顺服';
  }
  if (temp >= 1.4) return '釜中溶液翻涌着细密炽泡，金红微芒沿着玻壁螺旋攀升，散出干烈而锐利的气息';
  if (temp <= -1.0) return '釜中清液凝出薄如蝉翼的镜面霜纹，寒雾贴着釜沿缓缓垂落，静谧无声';
  return '釜内液面旋涡匀称，澄澈流光在硫汞盐的交汇处缓缓舒展，气机浑圆顺服';
}

function describeMetaphorTail(reaction, themes) {
  const flags = reaction.flags || {};
  const discId = reaction.discipline ? reaction.discipline.id : 'alchemy';
  const mainTheme = themes[0] || '星辉余韵';
  const secondTheme = themes[1] || '微妙气机';

  if (flags.isCookingTaboo) {
    return '尝之者恐觉唇齿发寒、神思恍惚，仿佛在误触禁忌边缘时被某种不可言说的阴影短暂注视。';
  }
  if (flags.isInverted) {
    return '携于身侧或启封之际，原本张扬的征兆悉数向内敛去，仿佛连周遭投落的光影与气息都会在「' + mainTheme + '」中慢上半拍。';
  }
  if (reaction.polarization) {
    return '此物舍弃圆融中庸而直趋「' + reaction.polarization.name + '」一极，触动「' + mainTheme + '」时锋芒毕露却也伴随凛然躁意。';
  }
  if (flags.isThermalSublimated) {
    return '成品仿佛同时封入了极炽与极寒的呼吸，在触动「' + mainTheme + '」的刹那，能于静默与爆发之间自如折转。';
  }
  if (flags.isThermalClash) {
    return '器物内里暗藏一触即发的刚烈张力，若能驯服这股躁气，或许会在紧要关头绽出出人意料的烈性余波。';
  }

  if (discId === 'forging') {
    return '挥持或披挂之时，器身似与「' + mainTheme + '」暗暗呼应，在锋芒与厚重之间透出难以言喻的器魂韵味。';
  }
  if (discId === 'cooking') {
    return '入口之后余韵悠长，暖意或清凉沿着肺腑缓缓散开，隐约令人想起「' + mainTheme + '」与「' + secondTheme + '」交织的片刻安宁。';
  }
  if (discId === 'tailoring') {
    return '着身或佩带之间几乎忘却重量，衣袂与纹路仿佛替人承接了「' + mainTheme + '」的庇护与微光。';
  }
  return '饮下、涂抹或启封于身侧之人，似乎能在呼吸之间隐约触及「' + mainTheme + '」与「' + secondTheme + '」交汇的余韵。';
}

function composeBlackboxAndRiddle(reaction, options) {
  const shell = getDisciplineShell(reaction && reaction.discipline && reaction.discipline.id);
  const allPlain = reaction && Array.isArray(reaction.entries) && reaction.entries.length > 0 &&
    reaction.entries.every((e) => e.item.profile.domain === 'plain');

  if (!reaction || !reaction.ready) {
    return {
      blackbox: {
        vesselStatusTitle: shell.vesselStatusTitle,
        vesselColorName: '素白静置',
        vesselHex: '#8d867a',
        thermalState: '静冷未燃',
        thermalLevel: 15,
        volatilityLabel: '平缓可控',
        lossSensory: '器壁洁净待料。',
        sensoryVisual: '器皿洁净待料，尚未引燃炉火。请择取主材与副材入槽。',
        balanceHint: '炉中空明，三原素尚未入席。',
        skyWhisper: '天幕静候开炉。',
        fragments: ['待料', '静炉']
      },
      riddle: {
        phase1Visual: '',
        phase2Vector: '',
        phase3Metaphor: '',
        fullText: ''
      }
    };
  }

  const domLum = (reaction.dominantLuminaries && reaction.dominantLuminaries[0])
    ? reaction.dominantLuminaries[0].id
    : 'mercury';
  const palette = LUMINARY_COLOR_PALETTE[domLum] || LUMINARY_COLOR_PALETTE.mercury;

  const avgTemp = reaction.field ? reaction.field.avgTemp : (reaction.polarity ? reaction.polarity.avgHeat : 0);
  const flags = reaction.flags || {};
  const vol = Number(reaction.volatility) || 0;

  let thermalLevel = Math.round(aocClamp(50 + avgTemp * 13 + vol * 6 + (flags.isThermalClash ? 12 : 0), 8, 96));
  let thermalState = '温润可控';
  if (vol >= 4 || flags.isThermalClash || flags.hasOverload || flags.isCookingTaboo) {
    thermalState = '狂躁欲裂';
  } else if (vol >= 2) {
    thermalState = '紧绷躁动';
  } else if (avgTemp >= 1.5) {
    thermalState = '炽盛奔涌';
  } else if (avgTemp >= 0.5) {
    thermalState = '温煦升腾';
  } else if (avgTemp <= -1.5) {
    thermalState = '寒冽凝霜';
  } else if (avgTemp <= -0.5) {
    thermalState = '清冷沉静';
  }

  let balanceHint = allPlain
    ? '凡尘胚料质朴稳重，无星曜偏性干涉，全凭匠艺本功成器。'
    : '器中气机平稳流转，静待合炼定型。';
  if (!allPlain) {
    if (reaction.triPrima && reaction.triPrima.inGoldenMercuryBand) {
      balanceHint = '液面旋涡匀称，硫汞盐气机浑圆顺服，毫无滞涩之感。';
    } else if (reaction.polarization) {
      balanceHint = '单极原素越线高悬，器内涌动着危险而纯粹的「' + reaction.polarization.name + '」极性。';
    } else if (flags.isDryStagnant) {
      balanceHint = '器底干涩焦鸣，烈性与凝滞相抗，似缺灵液牵引。';
    } else if (flags.isThermalClash) {
      balanceHint = '两股寒热烈性在暗中剧烈冲撞，亟需温和灵媒居中调停。';
    } else if (flags.isThermalSublimated) {
      balanceHint = '原本相克的极性在灵媒牵引下意外相容，气机隐隐拔升。';
    } else if (flags.hasOverload) {
      balanceHint = '同源星力堆叠过盛，器壁微微发颤，已有溢满反噬之兆。';
    } else if (flags.isInverted) {
      balanceHint = '催化剂激起幽微镜影，釜中原本的性味正悄悄向暗面折返。';
    }
  }

  // Sky whisper: dcMod < 0 is favorable (-DC), dcMod > 0 is adverse (+DC)
  let skyWhisper = '室内灯火安宁，星潮未见明显起伏。';
  const skyMods = reaction.skyModifiers || [];
  if (skyMods.length > 0) {
    const netSky = skyMods.reduce((acc, m) => acc + (Number(m.delta) || 0), 0);
    if (netSky < 0) {
      skyWhisper = '窗外天时星辉隐隐垂照釜面，炉中气机颇为顺服。';
    } else if (netSky > 0) {
      skyWhisper = '外界天象气脉与炉火隐隐相拗，控火需格外留神。';
    }
  }

  const lossSensory = reaction.silentLoss && reaction.silentLoss.sensory
    ? sanitizeNoStatNumbers(reaction.silentLoss.sensory)
    : '沸声与火色循规蹈矩，成色平正稳妥。';

  const themes = collectAspectThemes(reaction);
  const fragments = themes.slice(0, 3);
  if (reaction.mutationMeta && reaction.mutationMeta.name && !allPlain) {
    fragments[0] = reaction.mutationMeta.name;
  }
  if (fragments.length < 2) {
    fragments.push(flags.isInverted ? '倒影' : '凝韵');
  }

  const phase1Visual = sanitizeNoStatNumbers(describeVesselVisual(reaction, options));
  const vectorCore = themes.slice(0, 3).join('、');
  const phase2Vector = sanitizeNoStatNumbers('气机向【' + vectorCore + '】缓缓收束');
  const phase3Metaphor = sanitizeNoStatNumbers(describeMetaphorTail(reaction, themes));

  const fullText = sanitizeNoStatNumbers(
    '「' + phase1Visual + '；' + phase2Vector + '，' + phase3Metaphor + '」'
  );

  return {
    blackbox: {
      vesselStatusTitle: shell.vesselStatusTitle,
      vesselColorName: allPlain ? '素朴原色' : palette.name,
      vesselHex: allPlain ? '#8e887f' : palette.hex,
      thermalState: allPlain ? '常火平缓' : thermalState,
      thermalLevel: allPlain ? 42 : thermalLevel,
      volatilityLabel: reaction.volatilityProfile ? reaction.volatilityProfile.label : '平缓可控',
      lossSensory,
      sensoryVisual: phase1Visual + '。',
      balanceHint: sanitizeNoStatNumbers(balanceHint),
      skyWhisper: sanitizeNoStatNumbers(skyWhisper),
      fragments
    },
    riddle: {
      phase1Visual,
      phase2Vector,
      phase3Metaphor,
      fullText
    }
  };
}

module.exports = {
  INVERSION_PHRASE_MAP,
  LUMINARY_COLOR_PALETTE,
  sanitizeNoStatNumbers,
  invertKeyword,
  composeBlackboxAndRiddle
};
