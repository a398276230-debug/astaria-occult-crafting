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

const LUMINARY_SENSORY_CUE = {
  sun: ['灼目金芒与焦糖般炙烤气息', '日光折尘般的明亮棱光', '沉稳炽热的耀金余温'],
  mars: ['砖红火星与辛烈硫磺焦香', '暗红熔脉的骤热鼓动', '铁锈与炭火交织的爆裂燥意'],
  venus: ['微润花露与晨曦薄雾的清甜', '琥珀色柔光与温润草木回香', '似霞光垂落叶脉的柔韧脂韵'],
  moon: ['清寒银雾与潮湿夜露的微光', '水面浮银般的静谧冷辉', '似月影轻颤的幽凉澄澈'],
  mercury: ['澄青水纹与钟摆般细密的节律滴答', '流银折射的清冽泉气', '无声流动的明镜涟漪'],
  jupiter: ['苍翠林息与生机舒展的深沉草香', '润泽青辉与木质暖意', '若古树抽芽般的厚重律动'],
  saturn: ['细霜封冻的冷蓝寒气与寂静', '铅灰冰棱般的沉凝质地', '如高寒夜雪落定般的凛冽收敛']
};

const DISCIPLINE_OPUS_CONFIG = {
  alchemy: {
    artisan: '炼金师',
    scriptHint: '古典希伯来文或古希腊《翠玉录》风格',
    phases: '黑化剥离 → 白化澄洗 → 黄化启明 → 红化凝成',
    plainPhases: '净材初析 → 温火溶合 → 静滤澄液 → 封瓶收成',
    vesselNoun: '坩埚玻壁与药液',
    actionMedium: '控火手法、液态色泽与气泡递变、嗅觉与器壁声响'
  },
  forging: {
    artisan: '铁匠',
    scriptHint: '古老卢恩符文风格',
    phases: '炽熔破杂 → 叠锻塑骨 → 媒淬定魂 → 锋成鸣啸',
    plainPhases: '烧红脱渣 → 叠打塑形 → 浸水淬火 → 磨砺收锋',
    vesselNoun: '炉火与铁砧胚体',
    actionMedium: '风箱火候、重锤节律、火星飞溅与淬火白雾声响'
  },
  cooking: {
    artisan: '厨师',
    scriptHint: '古天城文秘仪祝词风格',
    phases: '净材醒味 → 猛火催香 → 文汤融韵 → 收汁封味',
    plainPhases: '刀工备料 → 旺火起香 → 文火炖融 → 收汁装盘',
    vesselNoun: '铜锅汤面与氤氲热雾',
    actionMedium: '刀工火候、油花汤色、香气层次与器皿余温'
  },
  tailoring: {
    artisan: '裁缝',
    scriptHint: '古老突厥星纹铭刻风格',
    phases: '理丝定经 → 引梭交纬 → 浸媒固色 → 收针敛芒',
    plainPhases: '量裁理线 → 穿针走纬 → 熨烫定型 → 收边锁线',
    vesselNoun: '织绷丝缕与流光暗纹',
    actionMedium: '理丝张力、梭影针脚、织面光折与垂坠触感'
  }
};

function aocHashString(str) {
  const s = String(str || '');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function computeRecipeSeed(reaction) {
  if (!reaction) return 0;
  const discId = reaction.discipline ? reaction.discipline.id : 'alchemy';
  const entrySig = (reaction.entries || [])
    .map((e) => (e.slotKey || '') + ':' + (e.item.profile ? e.item.profile.id : e.item.displayName) + ':' + (e.item.quality || ''))
    .join('|');
  const flagSig = reaction.flags ? Object.keys(reaction.flags).filter((k) => reaction.flags[k]).sort().join(',') : '';
  return aocHashString(discId + '#' + entrySig + '#' + String(reaction.checkBonus || 0) + '#' + flagSig);
}

function pickVariant(pool, seed, salt) {
  if (!Array.isArray(pool) || pool.length === 0) return '';
  const idx = aocHashString(String(seed) + ':' + String(salt || 0)) % pool.length;
  return pool[idx];
}

function sanitizeNoStatNumbers(text) {
  // Hard guardrail: strip any accidental numeric game stat expressions like +15%, +20点, 1d20, 攻击力+5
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
  return '逆转' + w + '之影';
}

function collectAspectThemes(reaction) {
  const rawWords = [];
  const entries = reaction.entries || [];
  for (let i = 0; i < entries.length; i++) {
    const p = entries[i].item.profile;
    if (!p || p.domain === 'plain') continue;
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
    return ['器韵初成', '质朴沉凝'];
  }

  if (reaction.flags && reaction.flags.isInverted) {
    return rawWords.slice(0, 4).map(invertKeyword);
  }
  return rawWords.slice(0, 4);
}

function describeVesselVisual(reaction, seed, allPlain) {
  const discId = reaction.discipline ? reaction.discipline.id : 'alchemy';
  const flags = reaction.flags || {};
  const heat = reaction.polarity ? reaction.polarity.avgHeat : 0;

  if (allPlain) {
    const plainPools = {
      forging: [
        '炭炉火色匀净，铁胚在敲打间褪去浮渣，逐渐显出紧实致密的锻纹',
        '砧上火花脆落，锤息稳健沉实，金属肌理一寸寸收束成形'
      ],
      cooking: [
        '锅中热气匀缓升腾，食材本味随火候渐次释出，香气清正扎实',
        '汤面细泡翻滚有序，原料在文火中彼此渗透，色泽温润诱人'
      ],
      tailoring: [
        '绷面上经纬张力均匀，梭影往来利落，织物纹理贴合顺滑',
        '针脚沿着布纹细密前行，材质在手底展露素净稳重的垂坠质感'
      ],
      alchemy: [
        '器皿中原料受热均匀化开，汤色由浊转清，未见异象波动，全凭火候收束',
        '釜内液面缓缓旋流，草木与矿粉依序溶解澄明，静待匠艺定型'
      ]
    };
    return pickVariant(plainPools[discId] || plainPools.alchemy, seed, 11);
  }

  if (flags.isCookingTaboo) {
    return pickVariant([
      '锅中汤汁翻起诡异的墨紫冷泡，刺鼻苦雾贴着锅沿倒卷，仿佛暗处有忌讳之影潜浮',
      '晦暗汤面骤然凝起一层油亮寒膜，辛苦异香令周遭烛火微微发青'
    ], seed, 12);
  }

  const vesselPlace = discId === 'forging'
    ? '砧火之间'
    : (discId === 'cooking' ? '锅釜之内' : (discId === 'tailoring' ? '织绷之上' : '釜壁深处'));

  if (flags.isThermalClash) {
    return pickVariant([
      vesselPlace + '冷焰与霜雾猛烈相撞，细碎爆响夹着火星乱窜，气机桀骜难驯',
      vesselPlace + '骤热与极寒彼此排斥撕扯，器身隐隐震颤，随时有失控掀翻之险'
    ], seed, 13);
  }
  if (flags.isThermalSublimated) {
    return pickVariant([
      vesselPlace + '冰火两极被柔汞丝缕凌空牵住，澄冷与炽辉交错旋绕，静极而蕴烈势',
      '原本相冲的冷热气脉在温和媒质中化险为夷，' + vesselPlace + '渐生双相交融的澄明流晕',
      '灵媒如细桥悬托寒暑两端，' + vesselPlace + '浮现明暗交替的螺旋辉纹，威势内敛'
    ], seed, 14);
  }
  if (flags.hasOverload) {
    return pickVariant([
      '同源星力在器皿深处层层堆叠呼啸，炉壁嗡鸣发烫，刺目光晕几欲破壁溢出',
      '过量星辉彼此挤压激荡，器内气机紧绷如满弓，溢散的余芒灼人眼目'
    ], seed, 15);
  }
  if (flags.isInverted) {
    return pickVariant([
      vesselPlace + '缓缓覆上一层暗银镜膜，升腾的光色悄然倒卷沉底，映出悖反常理的幽影',
      '一股冷冽镜辉掠过' + vesselPlace + '，原本外放的性味骤然内折，转作深邃暗涌'
    ], seed, 16);
  }
  if (flags.isDryStagnant) {
    return pickVariant([
      '器底干涩焦鸣，燥粒与寒盐彼此抵触板结，似缺一缕灵液引渡成流',
      '燥烈与僵凝在器内各踞一隅，火花与碎屑干磨作响，迟迟难以合流'
    ], seed, 17);
  }

  if (discId === 'forging') {
    if (heat >= 1.5) return pickVariant(['炉火吐出致密金赤长舌，胚体浮起匀称熔纹，铁锤落下回声清越', '烈焰舔舐矿髓，火星沿刃脊齐齐溅散，金铁气韵节节拔高'], seed, 21);
    if (heat <= -1.0) return pickVariant(['寒淬白雾在胚体凝出细密霜纹，冷光内敛，刃脊似有月色流走', '冷淬水声骤息，金属表面泛起清冽幽蓝光泽，锐意深藏不露'], seed, 22);
    return pickVariant(['砧台火色温润沉稳，铁髓与星辉在锤息间缓慢咬合，纹理渐显', '锤影起落有序，金铁与秘性在余温中渐渐融为一体'], seed, 23);
  }
  if (discId === 'cooking') {
    if (heat >= 1.2) return pickVariant(['汤锅滚起细密金泡，焦香与辛韵随热雾直冲梁间，令人微醺暖融', '猛火催开脂香与草木辛气，锅中红亮汤色跃动生辉'], seed, 24);
    if (heat <= -0.8) return pickVariant(['清汤浮着薄如晨露的冷香雾气，色泽澄明剔透，令人神思骤清', '凉润气雾自锅沿缓缓漫开，清冽余香悄然抚平燥意'], seed, 25);
    return pickVariant(['锅中沸腾匀称柔和，草木与果蜜余香回环交织，氤氲不散', '文火慢煨间诸味渐渐合拍，汤面泛起柔和温润的琉璃光泽'], seed, 26);
  }
  if (discId === 'tailoring') {
    if (heat >= 1.2) return pickVariant(['织梭疾走间丝缕泛起微暖辉泽，针脚密实而暗藏锋芒', '经纬在暖芒中紧密咬合，布面似有流火暗纹悄然游动'], seed, 27);
    if (heat <= -0.8) return pickVariant(['丝线在冷光下显出银霜般垂坠感，经纬交错处似能吸尽杂音', '寒辉顺着细密针路潜入织面，料身柔滑清冷如夜雾拂过'], seed, 28);
    return pickVariant(['经纬线在梭影中轻柔贴合，料面流转内敛微光，触感温顺服帖', '丝缕交织均匀有序，星辉随收针缓缓潜藏进布料肌理'], seed, 29);
  }

  if (heat >= 1.5) return pickVariant(['釜中溶液翻涌细密炽泡，金红微芒沿玻壁螺旋攀升，气息干烈锐利', '灼热气泡在清液底层次第炸开，赤金涟漪透出锋锐跃动之势'], seed, 31);
  if (heat <= -1.0) return pickVariant(['釜中清液凝出薄如蝉翼的镜面霜纹，寒雾贴壁垂落，静谧无声', '幽蓝冷液在器底缓缓回旋，霜晶微芒沿着玻壁静静舒展'], seed, 32);
  return pickVariant(['釜内液面旋涡匀称，澄澈流光在三原素交汇处缓缓舒展，气机顺服', '玻壁内色泽由晦转明，柔润液流带着细微清响缓慢归元'], seed, 33);
}

function describeSensoryVector(reaction, themes, seed, allPlain) {
  if (allPlain) {
    return '质地与火候循序归稳，毫无虚浮异芒';
  }
  const flags = reaction.flags || {};
  if (flags.isInverted) {
    const invWord = themes[0] || '暗面逆转';
    return pickVariant([
      '原本外显的星性尽数向暗面折返，隐隐透出' + invWord + '的悖反余象',
      '气机在镜膜后悄然反转，表象褪去而显露' + invWord + '的幽微底色'
    ], seed, 41);
  }
  const domLum = (reaction.dominantLuminaries && reaction.dominantLuminaries[0])
    ? reaction.dominantLuminaries[0].id
    : 'mercury';
  const cuePool = LUMINARY_SENSORY_CUE[domLum] || LUMINARY_SENSORY_CUE.mercury;
  const cue = pickVariant(cuePool, seed, 42);
  return pickVariant([
    '器内光影与气息渐渐拢作' + cue,
    '诸材星性经调停收束，在器壁间化作' + cue
  ], seed, 43);
}

function describeMetaphorTail(reaction, themes, seed, allPlain) {
  const flags = reaction.flags || {};
  const discId = reaction.discipline ? reaction.discipline.id : 'alchemy';

  if (allPlain) {
    const plainTail = {
      forging: '成器分量称手、刃脊厚实耐造，尽显纯熟打铁本功。',
      cooking: '入口本味醇正踏实，火候恰到好处，余香贴近日常烟火。',
      tailoring: '成衣剪裁利落贴身，针脚牢固耐用，触感素净舒适。',
      alchemy: '成品性状稳定澄净，药效全依原料本性与配比按部就班显露。'
    };
    return plainTail[discId] || plainTail.alchemy;
  }

  if (flags.isCookingTaboo) {
    return '入口恐觉唇齿发寒、神思恍惚，仿佛在误触忌讳边缘被不可言说的阴影掠过。';
  }
  if (flags.isInverted) {
    const invTheme = themes[0] || '逆转暗影';
    return '携于身侧或启封之际，张扬征兆悉数向内隐匿，连周遭光影与气息都似在' + invTheme + '的余韵中慢上半拍。';
  }
  if (flags.isThermalSublimated) {
    return pickVariant([
      '成器仿佛同时封存了凛冬静默与炽炉迸发的呼吸，动静之间暗藏张弛折转的余韵。',
      '冷冽镇定与灼热爆发并存于器物肌理之中，启封瞬间似能听见冰火合鸣的轻响。'
    ], seed, 51);
  }
  if (flags.isThermalClash) {
    return '器物深处潜伏着一触即发的刚烈张力，若能驯服这股躁气，紧要关头或会绽出惊人余波。';
  }

  if (discId === 'forging') {
    return pickVariant([
      '挥持或披挂之间，器身隐隐透出锋芒与厚重交织的沉凝器魂。',
      '寒铁余温未散，刃面流转的微芒似在静待主人第一次拔刃共鸣。'
    ], seed, 52);
  }
  if (discId === 'cooking') {
    return pickVariant([
      '入口之后温凉层次顺着肺腑次第舒展，令人在余香中寻得片刻清明安宁。',
      '热气散尽仍有清润回甘留于唇齿，仿佛把当夜星光与草木气息一并收进了碗中。'
    ], seed, 53);
  }
  if (discId === 'tailoring') {
    return pickVariant([
      '着身之间几乎忘却重量，衣袂暗纹似在无声替穿戴者承接星辉庇护。',
      '微光随步履在织面轻折，柔韧丝缕间藏着不动声色的守御气韵。'
    ], seed, 54);
  }
  return pickVariant([
    '启封或饮下之际，呼吸间似有星辉与草木气韵交汇舒展，留白余韵绵长不绝。',
    '液面微光随指尖轻晃而敛入深处，既显沉静克制，又暗蓄随时苏醒的灵性。'
  ], seed, 55);
}

function buildOpusDirective(reaction, seed, allPlain) {
  const discId = reaction.discipline ? reaction.discipline.id : 'alchemy';
  const cfg = DISCIPLINE_OPUS_CONFIG[discId] || DISCIPLINE_OPUS_CONFIG.alchemy;
  const flags = reaction.flags || {};

  if (allPlain) {
    return {
      isAllPlain: true,
      opusArcText: '按「' + cfg.plainPhases + '」四步工序扎实推进，重点呈现' + cfg.artisan + '的熟练手感与火候把控。',
      sensorySeedsText: cfg.vesselNoun + '的本色质地变化 / 材质受热或受力时的真实声响气味 / 器物成形后的实用手感与工艺细节（注：若检定失败或大失败，则转为火候失准或原料损毁之象）。',
      antiParrotRuleText: '严禁在正文或物品描述中照抄提示原词；请以平实精湛的匠艺细节呈现制作过程，不强行添加神秘学异象或古文字铭文，严禁越权自行设定规则外数值。'
    };
  }

  // Build dynamic turning point based on triggered reaction flags
  let turningFocus = '重点刻画主副星曜在后半程咬合共鸣、异象由散转聚的渐进张力。';
  if (flags.isCookingTaboo) {
    turningFocus = '重点刻画禁忌秽暗素材入锅后汤气骤寒发苦、炉灶异响频生的诡谲险象。';
  } else if (flags.isThermalClash) {
    turningFocus = '重点刻画极热与极寒正面冲撞、器壁爆响震颤且几近炸炉失控的危急压制。';
  } else if (flags.isThermalSublimated) {
    turningFocus = '重点刻画至热硫火与极寒凝盐在第二、三阶交界险些失控，又被温和灵媒居中牵引化克为生的惊险转折。';
  } else if (flags.hasOverload) {
    turningFocus = '重点刻画同源星力堆叠过载、器壁嗡鸣欲裂、' + cfg.artisan + '竭力泄压稳炉的紧绷时刻。';
  } else if (flags.isInverted) {
    turningFocus = '重点刻画催化剂投入后器内突生暗银镜膜、原本正向气机骤然倒卷向暗面折返的异变瞬间。';
  } else if (flags.isDryStagnant) {
    turningFocus = '重点刻画缺乏柔润灵媒引渡导致器底干涩焦鸣、材料顽抗凝滞的吃力调和。';
  } else if (reaction.triPrima && reaction.triPrima.inGoldenMercuryBand) {
    turningFocus = '重点刻画硫汞盐三原素借柔汞搭桥、由晦暗杂乱步步澄明圆满的流畅韵律。';
  }

  const domLums = Array.isArray(reaction.dominantLuminaries) ? reaction.dominantLuminaries : [];
  const lum1 = domLums[0] ? domLums[0].id : 'mercury';
  const lum2 = domLums[1] ? domLums[1].id : (lum1 === 'mars' ? 'saturn' : 'venus');
  const cue1 = pickVariant(LUMINARY_SENSORY_CUE[lum1] || LUMINARY_SENSORY_CUE.mercury, seed, 61);
  const cue2 = pickVariant(LUMINARY_SENSORY_CUE[lum2] || LUMINARY_SENSORY_CUE.venus, seed, 62);

  let finishFlavor = '成器瞬间异象敛入器身、余温与微光令周遭环境产生细微共鸣';
  if (flags.isThermalSublimated) {
    finishFlavor = '启封或出炉时在凛冽镇定与炽烈迸发之间自如折转的双相器韵';
  } else if (flags.isInverted) {
    finishFlavor = '成器后表象内敛无声、反令周遭光影与感知出现微妙暗面错位';
  } else if (flags.isThermalClash || flags.hasOverload) {
    finishFlavor = '成器表面潜伏克制不住的微颤余威，成败一线牵动器物稳定性';
  }

  const skyMods = reaction.skyModifiers || [];
  let skySeed = '';
  if (skyMods.length > 0) {
    skySeed = skyMods[0].delta > 0
      ? ' / 窗外天时星辉垂照助势的微妙呼应'
      : ' / 外界逆潮天象隐隐扯动炉火的额外阻力';
  }

  return {
    isAllPlain: false,
    opusArcText: sanitizeNoStatNumbers(
      '按「' + cfg.phases + '」四阶铺陈全过程；' + turningFocus
    ),
    sensorySeedsText: sanitizeNoStatNumbers(
      cue1 + '与' + cue2 + '的感官反差 / ' + cfg.vesselNoun + '随阶段递变的呼吸律动 / ' + finishFlavor + skySeed + '（注：若检定失败或大失败，则转为气机失衡反噬之象）。'
    ),
    antiParrotRuleText: sanitizeNoStatNumbers(
      '严禁在正文或物品描述中直接照抄上述意象原词、材料定性括号原句或配伍术语；请将其完全转译为' + cfg.artisan + '的' + cfg.actionMedium + '与旁观者反应。可在合炼高潮或成器凝华瞬间，于正文叙事独立成行穿插一句角色控炉秘仪低语或' + cfg.scriptHint + '的异域秘仪真言/器物铭文展现（严禁置入结算信息面板，严禁越权自行设定规则外数值）。'
    )
  };
}

function composeBlackboxAndRiddle(reaction) {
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
      },
      directive: {
        isAllPlain: false,
        opusArcText: '',
        sensorySeedsText: '',
        antiParrotRuleText: ''
      }
    };
  }

  const seed = computeRecipeSeed(reaction);
  const domLum = (reaction.dominantLuminaries && reaction.dominantLuminaries[0])
    ? reaction.dominantLuminaries[0].id
    : 'mercury';
  const palette = LUMINARY_COLOR_PALETTE[domLum] || LUMINARY_COLOR_PALETTE.mercury;

  const avgHeat = reaction.polarity ? reaction.polarity.avgHeat : 0;
  const flags = reaction.flags || {};

  // Thermal pointer 0..100
  let thermalLevel = Math.round(aocClamp(50 + avgHeat * 14 + (flags.isThermalClash ? 18 : 0) + (flags.hasOverload ? 15 : 0), 8, 96));
  let thermalState = '温润可控';
  if (flags.isThermalClash || flags.hasOverload || flags.isCookingTaboo) {
    thermalState = '狂躁欲裂';
  } else if (avgHeat >= 1.8) {
    thermalState = '炽盛奔涌';
  } else if (avgHeat >= 0.6) {
    thermalState = '温煦升腾';
  } else if (avgHeat <= -1.6) {
    thermalState = '寒冽凝霜';
  } else if (avgHeat <= -0.5) {
    thermalState = '清冷沉静';
  }

  // Sensory balance hint (strictly no numbers!)
  let balanceHint = allPlain
    ? '凡尘胚料质朴稳重，无星曜偏性干涉，全凭匠艺本功成器。'
    : '器中气机平稳流转，静待合炼定型。';
  if (!allPlain) {
    if (reaction.triPrima && reaction.triPrima.inGoldenMercuryBand) {
      balanceHint = '液面旋涡匀称，硫汞盐气机浑圆顺服，毫无滞涩之感。';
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

  // Sky whisper (no numbers!)
  let skyWhisper = '室内灯火安宁，星潮未见明显起伏。';
  const skyMods = reaction.skyModifiers || [];
  if (skyMods.length > 0) {
    const firstSky = skyMods[0];
    if (firstSky.delta > 0) {
      skyWhisper = '窗外天时星辉隐隐垂照釜面，炉中气机颇为顺服。';
    } else {
      skyWhisper = '外界天象气脉与炉火隐隐相拗，控火需格外留神。';
    }
  }

  const themes = collectAspectThemes(reaction);
  const fragments = allPlain
    ? ['素胚', '常火']
    : themes.slice(0, 3);
  if (fragments.length < 2) {
    fragments.push(flags.isInverted ? '倒影' : '凝韵');
  }

  const phase1Visual = sanitizeNoStatNumbers(describeVesselVisual(reaction, seed, allPlain));
  const phase2Vector = sanitizeNoStatNumbers(describeSensoryVector(reaction, themes, seed, allPlain));
  const phase3Metaphor = sanitizeNoStatNumbers(describeMetaphorTail(reaction, themes, seed, allPlain));
  const fullText = sanitizeNoStatNumbers(phase1Visual + '；' + phase2Vector + '，' + phase3Metaphor);
  const directive = buildOpusDirective(reaction, seed, allPlain);

  return {
    blackbox: {
      vesselStatusTitle: shell.vesselStatusTitle,
      vesselColorName: allPlain ? '素朴原色' : palette.name,
      vesselHex: allPlain ? '#8e887f' : palette.hex,
      thermalState: allPlain ? '常火平缓' : thermalState,
      thermalLevel: allPlain ? 42 : thermalLevel,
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
    },
    directive
  };
}

module.exports = {
  INVERSION_PHRASE_MAP,
  LUMINARY_COLOR_PALETTE,
  LUMINARY_SENSORY_CUE,
  DISCIPLINE_OPUS_CONFIG,
  aocHashString,
  sanitizeNoStatNumbers,
  invertKeyword,
  composeBlackboxAndRiddle
};
