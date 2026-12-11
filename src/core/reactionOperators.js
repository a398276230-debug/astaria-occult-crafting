'use strict';

const { aocClamp, aocRound2, aocDeepFreeze } = require('../versioning.js');
const {
  LUMINARIES,
  QUALITY_TIERS,
  CRAFT_DISCIPLINES,
  getStarInfo,
  getQualityInfo,
  getDisciplineShell
} = require('./occultLexicon.js');
const { normalizeSlotItems } = require('./slotAllocation.js');
const {
  resolveBaseProfileId,
  computeMaterialProficiency,
  buildProficiencyNarrative
} = require('./grimoireEngine.js');

const INVERSION_KEYWORD_RE = /反转|悖论|双相|剥离|颠倒|死寂|镜影|逆转/;
const SLOT_WEIGHTS = aocDeepFreeze({
  primary: 1.25,
  secondary: 0.95,
  medium: 0.75,
  catalyst: 0.65
});
const IN_SLOT_GAMMA = aocDeepFreeze([1.0, 0.55, 0.30]);

const TIER_SCALING_TABLE = aocDeepFreeze([
  { ritualCap: -2, backlashCap: 3, finalDcFloor: 4, tameABMax: 0, anchor: 0, minimumResistance: 0, masteryShift: -1 },
  { ritualCap: -3, backlashCap: 5, finalDcFloor: 7, tameABMax: 0.25, anchor: 1, minimumResistance: 1, masteryShift: -1 },
  { ritualCap: -5, backlashCap: 7, finalDcFloor: 12, tameABMax: 0.25, anchor: 3.5, minimumResistance: 3, masteryShift: -2 },
  { ritualCap: -7, backlashCap: 10, finalDcFloor: 19, tameABMax: 0.28, anchor: 7, minimumResistance: 6, masteryShift: -3 },
  { ritualCap: -10, backlashCap: 13, finalDcFloor: 32, tameABMax: 0.32, anchor: 12, minimumResistance: 10, masteryShift: -5 },
  { ritualCap: -13, backlashCap: 16, finalDcFloor: 50, tameABMax: 0.35, anchor: 18, minimumResistance: 16, masteryShift: -6 }
]);
const AUX_EXEMPT_RATE = 0.9;
const FULL_HARMONY_SCORE = 6;
const POLAR_HARMONY_SCORE = 2.4;
const CONSERVATION_STARS = new Set(['守望星', '老银色星环', '苍冕星', '后刻星', '长明星', '离调星']);

function isAuxiliarySlot(slotKey) {
  return slotKey === 'medium' || slotKey === 'catalyst';
}

function auxiliaryOutputFactor(targetTier, itemTier) {
  const gap = targetTier - itemTier;
  return gap <= 0 ? 1 : gap === 1 ? 0.85 : gap === 2 ? 0.55 : 0.25;
}

const PHASE_MUTATION_META = aocDeepFreeze({
  CONJUNCTION: {
    id: 'CONJUNCTION',
    name: '圣婚合璧',
    nameByDiscipline: { alchemy: '圣婚合璧', forging: '刚柔咬合', cooking: '五味和融', tailoring: '经纬相契' },
    baseDc: -1,
    baseVol: 0,
    motif: '阴阳交契、光暗与芳泽无缝圆融',
    motifByDiscipline: {
      alchemy: '阴阳交契、光暗与芳泽无缝圆融',
      forging: '铁骨与柔韧完美咬合、器型厚实圆融',
      cooking: '酸甜鲜辛层层相和、滋味饱满圆融',
      tailoring: '经纬交织浑然一体、流光与垂坠相契'
    }
  },
  SUBLIMATION: {
    id: 'SUBLIMATION',
    name: '冰火升华',
    nameByDiscipline: { alchemy: '冰火升华', forging: '激淬叠纹', cooking: '冰火鲜激', tailoring: '寒炽交绣' },
    baseDc: 3,
    bridgedDc: -2,
    baseVol: 3,
    bridgedVol: 1,
    motif: '极寒极热对撞化克为生，双色光环静极生威',
    motifByDiscipline: {
      alchemy: '极寒极热对撞化克为生，双色光环静极生威',
      forging: '赤铁寒淬化克为生，叠锻纹路刚柔并济',
      cooking: '冰鲜烈火相激出奇香，冷暖交融回味惊艳',
      tailoring: '霜丝灼缕互锁成双色暗纹，轻盈却藏锋芒'
    }
  },
  CALCINATION: {
    id: 'CALCINATION',
    name: '煅烧破壁',
    nameByDiscipline: { alchemy: '煅烧破壁', forging: '烈焰重锻', cooking: '猛火炙香', tailoring: '灼丝炼纹' },
    baseDc: 1,
    baseVol: 2,
    motif: '猛火焚杂留纯、破甲焚魔、灰烬复燃',
    motifByDiscipline: {
      alchemy: '猛火焚杂留纯、破甲焚魔、灰烬复燃',
      forging: '烈焰焚尽矿渣、重锤开锋、破甲撼盾',
      cooking: '烈火快炙锁汁、焦香四溢、提振战意',
      tailoring: '炽辉烙入线脚、锋纹暗藏、辟寒拒邪'
    }
  },
  DISSOLUTION: {
    id: 'DISSOLUTION',
    name: '潮汐解离',
    nameByDiscipline: { alchemy: '潮汐解离', forging: '柔水退火', cooking: '鲜汤化韵', tailoring: '流丝浸染' },
    baseDc: -1,
    baseVol: 1,
    motif: '化坚为柔、渗透灵脉、洗刷滞涩',
    motifByDiscipline: {
      alchemy: '化坚为柔、渗透灵脉、洗刷滞涩',
      forging: '退火消除内应力、金属流纹柔顺致密',
      cooking: '清汤浸透肌理、去腥解腻、鲜味悠长',
      tailoring: '秘染顺滑浸润纤维、触感如水垂坠无声'
    }
  },
  FERMENTATION: {
    id: 'FERMENTATION',
    name: '酵化生发',
    nameByDiscipline: { alchemy: '酵化生发', forging: '活脉回春', cooking: '醇酿生鲜', tailoring: '灵藤滋织' },
    baseDc: -1,
    baseVol: 0,
    motif: '草木苏生、生机绵延、醇化回甘',
    motifByDiscipline: {
      alchemy: '草木苏生、生机绵延、醇化回甘',
      forging: '灵木与生机矿韵渗入器骨、温养耐久',
      cooking: '醇酿发鲜、草木甘香绵延、温胃固本',
      tailoring: '草木灵丝生机流转、透气柔韧、着身回气'
    }
  },
  DISTILLATION: {
    id: 'DISTILLATION',
    name: '澄澈精馏',
    nameByDiscipline: { alchemy: '澄澈精馏', forging: '精钢去浊', cooking: '吊清提鲜', tailoring: '素缕澄织' },
    baseDc: -2,
    baseVol: 0,
    motif: '降噪提纯、精准控时、澄明守神',
    motifByDiscipline: {
      alchemy: '降噪提纯、精准控时、澄明守神',
      forging: '千锤去浊、重心精准、灵力传导无阻',
      cooking: '文火吊清汤底、杂质尽除、入口清神醒脑',
      tailoring: '细针去糙、丝理澄明、术式导流精准无滞'
    }
  },
  COAGULATION: {
    id: 'COAGULATION',
    name: '凝晶封缄',
    nameByDiscipline: { alchemy: '凝晶封缄', forging: '寒钢铸壁', cooking: '凝冻封鲜', tailoring: '密针锁咒' },
    baseDc: 1,
    baseVol: 1,
    motif: '结晶锁咒、重甲壁垒、界限隔绝',
    motifByDiscipline: {
      alchemy: '结晶锁咒、重甲壁垒、界限隔绝',
      forging: '致密硬钢稳固如壁、极耐重击与魔压',
      cooking: '厚醇凝汁封锁灵味、持久饱腹守元',
      tailoring: '双股密针锁死术式、防割隔魔稳若软甲'
    }
  },
  PROJECTION: {
    id: 'PROJECTION',
    name: '幻变折射',
    nameByDiscipline: { alchemy: '幻变折射', forging: '诡锋折影', cooking: '迷梦奇味', tailoring: '幻彩折光' },
    baseDc: 2,
    baseVol: 2,
    motif: '迷狂致幻、暗面折射、悖论奇物',
    motifByDiscipline: {
      alchemy: '迷狂致幻、暗面折射、悖论奇物',
      forging: '刃光诡谲折射、出招难测、暗藏悖论奇效',
      cooking: '味觉层次如梦似幻、入口颠覆感官',
      tailoring: '布面随光影折转幻彩、极利敛息匿踪'
    }
  },
  PLAIN: {
    id: 'PLAIN',
    name: '素朴匠艺',
    nameByDiscipline: { alchemy: '素朴匠艺', forging: '本功锻艺', cooking: '本味厨艺', tailoring: '本工针艺' },
    baseDc: 0,
    baseVol: 0,
    motif: '无星曜偏性干涉，全凭本功器艺成型',
    motifByDiscipline: {
      alchemy: '无星曜偏性干涉，全凭调剂本功成器',
      forging: '无星曜偏性干涉，全凭抡锤锻打本功成器',
      cooking: '无星曜偏性干涉，全凭灶火调味本功成肴',
      tailoring: '无星曜偏性干涉，全凭剪裁针脚本功成衣'
    }
  }
});

function resolvePhaseMetaForDiscipline(mutationKind, disciplineId) {
  const base = PHASE_MUTATION_META[mutationKind] || PHASE_MUTATION_META.CONJUNCTION;
  const disc = disciplineId || 'alchemy';
  return {
    ...base,
    name: (base.nameByDiscipline && base.nameByDiscipline[disc]) || base.name,
    motif: (base.motifByDiscipline && base.motifByDiscipline[disc]) || base.motif
  };
}

// Complete 28 unordered luminary pairs -> 8 orthogonal mutation kinds
const LUMINARY_PAIR_PHASE_MAP = aocDeepFreeze({
  'moon+sun': 'CONJUNCTION',
  'moon+venus': 'CONJUNCTION',
  'jupiter+venus': 'CONJUNCTION',
  'sun+venus': 'CONJUNCTION',
  'venus+venus': 'CONJUNCTION',
  'mars+saturn': 'SUBLIMATION',
  'saturn+sun': 'SUBLIMATION',
  'mars+mercury': 'SUBLIMATION',
  'mars+mars': 'CALCINATION',
  'mars+sun': 'CALCINATION',
  'jupiter+mars': 'CALCINATION',
  'sun+sun': 'CALCINATION',
  'mercury+moon': 'DISSOLUTION',
  'moon+moon': 'DISSOLUTION',
  'mercury+saturn': 'DISSOLUTION',
  'jupiter+mercury': 'FERMENTATION',
  'jupiter+jupiter': 'FERMENTATION',
  'jupiter+sun': 'FERMENTATION',
  'jupiter+moon': 'FERMENTATION',
  'mercury+mercury': 'DISTILLATION',
  'mercury+sun': 'DISTILLATION',
  'mercury+venus': 'DISTILLATION',
  'saturn+saturn': 'COAGULATION',
  'jupiter+saturn': 'COAGULATION',
  'saturn+venus': 'COAGULATION',
  'moon+saturn': 'PROJECTION',
  'mars+venus': 'PROJECTION',
  'mars+moon': 'PROJECTION'
});

const POLARIZATION_ROUTES = aocDeepFreeze({
  pure_saint_sulfur: {
    id: 'pure_saint_sulfur',
    prima: 'sulfur',
    name: '至纯圣硫',
    dcDelta: 2,
    volDelta: 1,
    masteryShift: TIER_SCALING_TABLE[0].masteryShift,
    rangeAdvice: '同品质效果上沿倾向',
    flavor: '祝圣净火、破邪真实、不熄恒温',
    flavorByDiscipline: {
      alchemy: '祝圣净火、破邪灵药、不熄恒温',
      forging: '圣耀烙刃、破邪锋芒、龙语火印',
      cooking: '祝圣金宴、涤秽暖胃、恒温战粮',
      tailoring: '辉煌圣纹、破暗流光、御寒礼服'
    }
  },
  raging_cataclysm_sulfur: {
    id: 'raging_cataclysm_sulfur',
    prima: 'sulfur',
    name: '狂暴劫硫',
    dcDelta: 3,
    volDelta: 3,
    masteryShift: TIER_SCALING_TABLE[0].masteryShift,
    rangeAdvice: '同品质极性顶段倾向',
    flavor: '爆裂破甲、焚脉亢奋、高危高伤',
    flavorByDiscipline: {
      alchemy: '爆裂魔药、焚脉亢奋、烈性爆弹',
      forging: '狂战重刃、碎甲冲击、炽热崩斩',
      cooking: '烈辣狂肴、燃血亢奋、透支爆发',
      tailoring: '灼焰战袍、荆棘反刺、狂袭披风'
    }
  },
  flux_phantom_mercury: {
    id: 'flux_phantom_mercury',
    prima: 'mercury',
    name: '无定流汞',
    dcDelta: 2,
    volDelta: 2,
    masteryShift: TIER_SCALING_TABLE[0].masteryShift,
    rangeAdvice: '同品质灵动上沿倾向',
    flavor: '双相幻影、瞬发无痕、精神共鸣与迷梦',
    flavorByDiscipline: {
      alchemy: '双相幻药、瞬发迷雾、精神致幻',
      forging: '活银软剑、诡道轻刃、灵动偏折',
      cooking: '迷梦琼浆、通灵幻菌、感官共鸣',
      tailoring: '幻彩流纱、匿踪斗篷、无声步履'
    }
  },
  law_equilibrium_mercury: {
    id: 'law_equilibrium_mercury',
    prima: 'mercury',
    name: '等价律汞',
    dcDelta: 1,
    volDelta: 1,
    masteryShift: TIER_SCALING_TABLE[0].masteryShift,
    rangeAdvice: '同品质精密上沿倾向',
    flavor: '精准控时、冷却缩减、魔力回流与绝对调和',
    flavorByDiscipline: {
      alchemy: '精准控时、魔力回流、绝对中和',
      forging: '精密机括、同调法杖、导魔回路',
      cooking: '清心茗膳、平复魔力、节律回气',
      tailoring: '恒温自洁、空间折叠、术式导流'
    }
  },
  abyssal_dead_salt: {
    id: 'abyssal_dead_salt',
    prima: 'salt',
    name: '恒定死盐',
    dcDelta: 3,
    volDelta: 3,
    masteryShift: TIER_SCALING_TABLE[0].masteryShift,
    rangeAdvice: '同品质极性顶段倾向',
    flavor: '极寒封冻、剧毒沉淀、概念锁死与界限隔绝',
    flavorByDiscipline: {
      alchemy: '极寒封冻、剧毒沉淀、概念锁死',
      forging: '白极寒铁、重盾壁垒、断魔重甲',
      cooking: '寒髓冷脍、止痛凝躯（慎防禁忌）',
      tailoring: '隔魔铅衬、敛息重氅、绝对封缄'
    }
  },
  vital_living_salt: {
    id: 'vital_living_salt',
    prima: 'salt',
    name: '温润生盐',
    dcDelta: 1,
    volDelta: 1,
    masteryShift: TIER_SCALING_TABLE[0].masteryShift,
    rangeAdvice: '同品质稳固上沿倾向',
    flavor: '厚重护盾、长效固本、生机结晶与坚韧耐久',
    flavorByDiscipline: {
      alchemy: '长效固本、生机结晶、缓冲护盾',
      forging: '矮人厚甲、坚韧耐久、守望重盾',
      cooking: '醇厚浓汤、固本培元、长效饱腹',
      tailoring: '魔皮软甲、韧丝护衬、安眠绒袍'
    }
  }
});

const SILENT_LOSS_TIERS = aocDeepFreeze([
  {
    tier: 'S',
    maxScore: 14,
    prefixes: { alchemy: '凝萃·', forging: '满刃·', cooking: '绝味·', tailoring: '无瑕·' },
    bonusGuidance: '冠此前缀者，当为同品质之至善：形制完满无瑕、效用发挥至该品质上限且更稳、几无附带瑕疵。',
    sensory: '器壁澄明不挂一丝残渣，散逸的微光悉数倒卷敛入器心。',
    sensoryByDiscipline: {
      alchemy: '器壁澄明不挂一丝残渣，散逸的微光悉数倒卷敛入器心。',
      forging: '锤印浑然一体不见半分夹渣，星辉顺着血槽悉数敛入钢芯。',
      cooking: '汤色清亮见底不留半点浮沫，散逸的奇香尽数锁入食材肌理。',
      tailoring: '针脚细密无痕不露一丝线头，流转的星芒悉数织入经纬暗纹。'
    },
    rangeHint: '55%–60% 饱满上沿',
    actionNote: '零损完满品相：建议在<品质效果限定规则>成功区间取 55%–60% 饱满上沿，外观剔透完满',
    actionNoteByDiscipline: {
      alchemy: '零损完满品相：建议在<品质效果限定规则>成功区间取 55%–60% 饱满上沿，药液剔透完满',
      forging: '零损完满品相：建议在<品质效果限定规则>成功区间取 55%–60% 饱满上沿，器身寒光内敛浑然天成',
      cooking: '零损完满品相：建议在<品质效果限定规则>成功区间取 55%–60% 饱满上沿，色香俱绝入口余韵悠长',
      tailoring: '零损完满品相：建议在<品质效果限定规则>成功区间取 55%–60% 饱满上沿，剪裁无瑕流光服帖'
    }
  },
  {
    tier: 'A',
    maxScore: 32,
    prefixes: { alchemy: '澄净·', forging: '精锻·', cooking: '醇厚·', tailoring: '密实·' },
    bonusGuidance: '冠此前缀者，当为同品质之上乘：形制整洁、效用较同品质常规更稳、附带瑕疵明显更少。',
    sensory: '火候收束利落，仅器沿浮起一圈极薄的白汽清沫。',
    sensoryByDiscipline: {
      alchemy: '火候收束利落，仅器沿浮起一圈极薄的白汽清沫。',
      forging: '回火收锤利落，仅刃脊掠过一缕极淡的青白氧化火云。',
      cooking: '收汁起锅利落，仅锅沿挂着一圈晶莹的琥珀油花。',
      tailoring: '收针封边利落，仅衬里边缘留有一缕极轻的浮绒微光。'
    },
    rangeHint: '50%–55% 中上段',
    actionNote: '低损上品相：建议在<品质效果限定规则>成功区间取 50%–55% 中上段'
  },
  {
    tier: 'B',
    maxScore: 54,
    prefixes: { alchemy: '', forging: '', cooking: '', tailoring: '' },
    bonusGuidance: '',
    sensory: '沸声与火色循规蹈矩，成色平正稳妥。',
    sensoryByDiscipline: {
      alchemy: '沸声与火色循规蹈矩，成色平正稳妥。',
      forging: '锤音与火色中规中矩，器型平正扎实。',
      cooking: '火候与咸淡中规中矩，色香平正稳妥。',
      tailoring: '走梭与绷力中规中矩，剪裁平正服帖。'
    },
    rangeHint: '45%–50% 标准中段',
    actionNote: '常态标准品相：按原版取 45%–50% 中段'
  },
  {
    tier: 'C',
    maxScore: 74,
    prefixes: { alchemy: '粗砺·', forging: '涩锋·', cooking: '焦边·', tailoring: '毛边·' },
    bonusGuidance: '冠此前缀者，核心效用不减而形制留瑕：外观可见粗糙痕迹、效用发挥略显不稳，或带轻微负面余韵。',
    sensory: '釜底结出一层暗褐焦垢，颇多灵韵随杂烟逸散。',
    sensoryByDiscipline: {
      alchemy: '釜底结出一层暗褐焦垢，颇多灵韵随杂烟逸散。',
      forging: '砧面溅落不少暗黑氧化铁皮，些许星髓在急锻中散逸。',
      cooking: '锅底粘着一层微苦焦巴，几分鲜灵之气随油烟散失。',
      tailoring: '布缘起了些许毛糙浮线，部分灵韵在紧绷抽丝间泄溢。'
    },
    rangeHint: '40%–45% 下沿',
    actionNote: '高损粗犷品相：建议取 40%–45% 下沿，保留核心效果但外观略带瑕疵',
    actionNoteByDiscipline: {
      alchemy: '高损粗犷品相：建议取 40%–45% 下沿，保留核心药效但略带浊气或苦涩尾韵',
      forging: '高损粗犷品相：建议取 40%–45% 下沿，保留核心威能但器身略带粗锤痕或烟熏氧化斑',
      cooking: '高损粗犷品相：建议取 40%–45% 下沿，保留核心滋养但边缘微焦略带苦香',
      tailoring: '高损粗犷品相：建议取 40%–45% 下沿，保留核心护效但针脚略显粗放带少许毛边'
    }
  },
  {
    tier: 'D',
    maxScore: 100,
    prefixes: { alchemy: '残响·', forging: '裂纹·', cooking: '走味·', tailoring: '绽线·' },
    bonusGuidance: '冠此前缀者，仅余险峻残效：效用明显折损、外观带明显缺陷，附带负面余韵的风险更高。',
    sensory: '器皿嘶鸣震颤，精华十去其六，唯余一缕险峻残响勉力凝形。',
    sensoryByDiscipline: {
      alchemy: '器皿嘶鸣震颤，精华十去其六，唯余一缕险峻残响勉力凝形。',
      forging: '铁砧悲鸣震颤，胚体暗藏细微惊裂，唯余一缕凶险锋气勉力维持。',
      cooking: '汤锅嘶响干涸，本味折损大半，唯余一抹险峻奇味勉强成菜。',
      tailoring: '绣绷铮鸣欲断，经纬暗留绽线瑕疵，唯余一缕孤险灵纹勉力锁合。'
    },
    rangeHint: '40% 保底线',
    actionNote: '极限越阶瑕疵品相：取 40% 保底线，并附带一件有故事感的瑕疵外观细节',
    actionNoteByDiscipline: {
      alchemy: '极限越阶残响品相：取 40% 保底线，冠以「残响·」前缀并附带细微沉淀或裂纹瓶壁等故事感瑕疵',
      forging: '极限越阶惊裂品相：取 40% 保底线，冠以「裂纹·」前缀并附带细微锻裂火痕等故事感瑕疵',
      cooking: '极限越阶走味品相：取 40% 保底线，冠以「走味·」前缀并附带奇特焦辛偏味等故事感瑕疵',
      tailoring: '极限越阶绽线品相：取 40% 保底线，冠以「绽线·」前缀并附带急针补缀或暗裂线脚等故事感瑕疵'
    }
  }
]);

function lookupLuminaryPairPhase(lumA, lumB) {
  if (!lumA && !lumB) return 'PLAIN';
  const a = lumA || lumB;
  const b = lumB || lumA;
  const key = a <= b ? (a + '+' + b) : (b + '+' + a);
  return LUMINARY_PAIR_PHASE_MAP[key] || 'CONJUNCTION';
}

function collectSlotEntries(slots, disciplineId) {
  const ordered = [];
  const shell = getDisciplineShell(disciplineId || 'alchemy');
  const keys = ['primary', 'secondary', 'medium', 'catalyst'];
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const arr = normalizeSlotItems(slots && slots[key]);
    for (let idx = 0; idx < arr.length; idx++) {
      const item = arr[idx];
      if (item && item.profile) {
        ordered.push({
          slotKey: key,
          slotIndex: idx,
          slotCount: arr.length,
          slotLabel: shell.slots[key].actionPrefix,
          item
        });
      }
    }
  }
  return ordered;
}

function downgradeQualityByOne(qualityId) {
  const idx = QUALITY_TIERS.findIndex((q) => q.id === qualityId);
  if (idx <= 0) return '普通';
  return QUALITY_TIERS[idx - 1].id;
}

function getLowerQuality(qA, qB) {
  const infoA = getQualityInfo(qA);
  const infoB = getQualityInfo(qB);
  return infoA.tier <= infoB.tier ? infoA.id : infoB.id;
}

function getProfileField(profile) {
  if (!profile || profile.domain === 'plain') {
    return { temp: 0, flux: 0 };
  }
  if (profile.field && Number.isFinite(profile.field.temp) && Number.isFinite(profile.field.flux)) {
    return { temp: profile.field.temp, flux: profile.field.flux };
  }
  const pol = profile.polarity || { heat: 0, order: 0 };
  return {
    temp: Number.isFinite(pol.heat) ? pol.heat : 0,
    flux: Number.isFinite(pol.order) ? -pol.order : 0
  };
}

function computeDicePoolAdvice(actorStats, qualityTier) {
  if (!actorStats || !Number.isFinite(actorStats.lifeTier)) {
    return null;
  }
  const lifeTier = actorStats.lifeTier;
  if (lifeTier > qualityTier) {
    return {
      mode: 'advantage',
      label: '优势（2d20 取高）',
      autoSuccessHint: lifeTier - qualityTier > 2 ? '层级压制 >2，按原版协议可视为稳成' : null
    };
  }
  if (lifeTier < qualityTier) {
    return {
      mode: 'disadvantage',
      label: '劣势（2d20 取低）',
      autoSuccessHint: null
    };
  }
  return {
    mode: 'normal',
    label: '平级（1d20）',
    autoSuccessHint: null
  };
}

const VOLATILITY_PROFILES_BY_DISCIPLINE = aocDeepFreeze({
  alchemy: {
    steady: '稳态明炉',
    rippling: '活水微澜',
    tense: {
      label: '紧绷险炉',
      clause: '紧绷炉压条款：若检定失败且原始 d20 <= 2，本次失败升级为【炸炉反噬】（按大失败 100% 损毁投入物，并描写浓烟呛人或反应釜炸裂）'
    },
    critical: {
      label: '狂躁险炉',
      clause: '极危炸炉赌约：成器则词条偏向鲜明极性；一旦检定失败且原始 d20 <= 4，直接触发【炸炉重度反噬】（投入物 100% 销毁 + 资源消耗额外多扣 20% 精力/法力并描写气浪掀翻炼金台面的戏剧场面）'
    }
  },
  forging: {
    steady: '沉砧稳火',
    rippling: '炽炭微鸣',
    tense: {
      label: '紧绷惊砧',
      clause: '紧绷砧裂条款：若检定失败且原始 d20 <= 2，本次失败升级为【崩刃惊裂】（按大失败 100% 损毁投入胚料，并描写火星迸溅、胚体脆断或震麻虎口）'
    },
    critical: {
      label: '狂躁劫炉',
      clause: '极危锻裂赌约：成器则词条偏向鲜明极性；一旦检定失败且原始 d20 <= 4，直接触发【熔芯炸砧重度反噬】（投入物 100% 销毁 + 资源消耗额外多扣 20% 体力/法力并描写赤铁迸裂掀翻铁砧的戏剧场面）'
    }
  },
  cooking: {
    steady: '文火恬静',
    rippling: '清沸微澜',
    tense: {
      label: '急火抢锅',
      clause: '急火焦锅条款：若检定失败且原始 d20 <= 2，本次失败升级为【焦糊毁锅】（按大失败 100% 损毁投入食材，并描写黑烟窜灶、汤汁苦焦碳化）'
    },
    critical: {
      label: '狂沸溢锅',
      clause: '极危猛灶赌约：成肴则词条偏向鲜明极性；一旦检定失败且原始 d20 <= 4，直接触发【爆锅窜焰重度反噬】（投入物 100% 销毁 + 资源消耗额外多扣 20% 精力/法力并描写滚油烈焰掀翻灶案的戏剧场面）'
    }
  },
  tailoring: {
    steady: '顺纹安梭',
    rippling: '轻弦微颤',
    tense: {
      label: '紧绷乱梭',
      clause: '紧绷乱线条款：若检定失败且原始 d20 <= 2，本次失败升级为【崩线裂帛】（按大失败 100% 损毁投入面料，并描写附魔丝线铮然崩断、锦帛撕裂）'
    },
    critical: {
      label: '狂乱惊梭',
      clause: '极危逆纹赌约：成衣则词条偏向鲜明极性；一旦检定失败且原始 d20 <= 4，直接触发【术式反噬焚帛】（投入物 100% 销毁 + 资源消耗额外多扣 20% 体力/法力并描写失控魔纹撕碎绣绷的戏剧场面）'
    }
  }
});

function resolveVolatilityProfile(volatility, disciplineId) {
  const v = aocClamp(Math.round(volatility || 0), 0, 6);
  const dict = VOLATILITY_PROFILES_BY_DISCIPLINE[disciplineId] || VOLATILITY_PROFILES_BY_DISCIPLINE.alchemy;
  if (v >= 4) {
    return {
      level: v,
      grade: 'critical',
      label: dict.critical.label,
      mishapD20Max: 4,
      clause: dict.critical.clause
    };
  }
  if (v >= 2) {
    return {
      level: v,
      grade: 'tense',
      label: dict.tense.label,
      mishapD20Max: 2,
      clause: dict.tense.clause
    };
  }
  if (v === 1) {
    return {
      level: v,
      grade: 'rippling',
      label: dict.rippling,
      mishapD20Max: 1,
      clause: null
    };
  }
  return {
    level: v,
    grade: 'calm',
    label: dict.steady,
    mishapD20Max: 1,
    clause: null
  };
}

function computeSilentLossProfile(params) {
  const disciplineId = (params && params.disciplineId) || 'alchemy';
  const targetQualityTier = Math.max(1, Math.min(6, Number(params && params.targetQualityTier) || 1));
  const actorTier = Number.isFinite(params && params.effectiveActorTier)
    ? Math.max(0, Math.min(7, params.effectiveActorTier))
    : targetQualityTier;
  const entries = Array.isArray(params && params.entries) ? params.entries : [];
  const actorGrimoire = (params && params.actorGrimoire) || null;
  const skyLossDelta = Number(params && params.skyLossDelta) || 0;
  const craftLossDelta = Number(params && params.craftLossDelta) || 0;

  // 1. Tier pressure delta
  let deltaTier = 8;
  if (targetQualityTier > actorTier) {
    deltaTier = (targetQualityTier - actorTier) * 24;
  } else if (targetQualityTier < actorTier) {
    deltaTier = Math.max(-24, (targetQualityTier - actorTier) * 12);
  }

  // 2. Weighted proficiency reduction (Slot A 0.45, B 0.30, C+D 0.25)
  const slotWeightMap = { primary: 0.45, secondary: 0.30, medium: 0.125, catalyst: 0.125 };
  let profSum = 0;
  let profWeightSum = 0;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const baseW = (slotWeightMap[e.slotKey] || 0.125) / Math.max(1, e.slotCount || 1);
    const prof = computeMaterialProficiency(e.item, e.item.quality, actorGrimoire, actorTier);
    profSum += prof.lossReduction * baseW;
    profWeightSum += baseW;
  }
  const deltaProf = profWeightSum > 0 ? Math.round(profSum / profWeightSum) : 0;

  const score = aocClamp(Math.round(32 + deltaTier - deltaProf + skyLossDelta + craftLossDelta), 0, 100);
  const tierSpec = SILENT_LOSS_TIERS.find((t) => score <= t.maxScore) || SILENT_LOSS_TIERS[SILENT_LOSS_TIERS.length - 1];
  const prefix = (tierSpec.prefixes && tierSpec.prefixes[disciplineId]) || '';
  const sensory = (tierSpec.sensoryByDiscipline && tierSpec.sensoryByDiscipline[disciplineId]) || tierSpec.sensory;
  const actionNote = (tierSpec.actionNoteByDiscipline && tierSpec.actionNoteByDiscipline[disciplineId]) || tierSpec.actionNote;
  const bonusGuidance = tierSpec.bonusGuidance || '';

  return {
    lossScore: score,
    tier: tierSpec.tier,
    prefix,
    sensory,
    rangeHint: tierSpec.rangeHint,
    actionNote,
    bonusGuidance,
    breakdown: {
      base: 32,
      deltaTier,
      deltaProf: -deltaProf,
      deltaSky: skyLossDelta,
      deltaCraft: craftLossDelta
    }
  };
}

function evaluateSkyMatrix(params) {
  const {
    skyContext,
    openSkyWindow,
    luminarySet,
    starNameSet,
    primarySecondaryStars,
    catalystStars,
    entries,
    disciplineId,
    avgTemp,
    alchemySolvent
  } = params;

  const mods = [];
  let skyVolDelta = 0;
  let skyLossDelta = 0;
  let clockHarmonize = false;

  if (!skyContext) {
    return { mods, skyVolDelta, skyLossDelta, clockHarmonize, matrixLabel: null };
  }

  const gateMode = (skyContext.location && skyContext.location.gateMode) || 'sanctuary';
  const isSanctuary = gateMode === 'sanctuary';
  const windowOpen = Boolean(openSkyWindow);
  const sheltered = isSanctuary && !windowOpen;

  // 1) 7-day Pendulum Weekday Law (works even in standalone mode if stat_data.世界.时间 carries 星期X)
  const weekday = skyContext.time && Number.isFinite(skyContext.time.weekday) ? skyContext.time.weekday : null;
  if (weekday === 0 && luminarySet.has('mars')) {
    mods.push({
      id: 'sky-pendulum-sunday',
      name: '周摆·星期日（炽炬掩守望）',
      delta: -1,
      category: 'sky',
      detail: '星期日炽炬星当权，火曜熔炼与破壁顺风'
    });
  } else if ((weekday === 3 || weekday === 4) && (luminarySet.has('saturn') || luminarySet.has('mars'))) {
    if (luminarySet.has('saturn')) {
      mods.push({
        id: 'sky-pendulum-wedthu',
        name: '周摆·守望当权',
        delta: -1,
        category: 'sky',
        detail: '周三/周四守望星掩炽炬，土曜定型与封存顺风'
      });
    }
    if (luminarySet.has('mars')) {
      skyVolDelta -= 1;
    }
  }

  const discShell = getDisciplineShell(disciplineId || 'alchemy');
  const openVerb = disciplineId === 'forging' ? '开砧' : (disciplineId === 'cooking' ? '开灶' : (disciplineId === 'tailoring' ? '引梭' : '开炉'));
  const vesselShort = disciplineId === 'forging' ? '砧' : (disciplineId === 'cooking' ? '锅' : (disciplineId === 'tailoring' ? '绷' : '炉'));
  const tensionWord = discShell.tensionLabel || '炉压';

  // 2) Clock Star Noon / Midnight Blink Window (11:30-12:30 or 23:30-00:30)
  const hour = skyContext.time && Number.isFinite(skyContext.time.hour) ? skyContext.time.hour : null;
  const minute = skyContext.time && Number.isFinite(skyContext.time.minute) ? skyContext.time.minute : 0;
  if (hour != null) {
    const mins = hour * 60 + minute;
    const inNoonWindow = mins >= 11 * 60 + 30 && mins <= 12 * 60 + 30;
    const inMidnightWindow = mins >= 23 * 60 + 30 || mins <= 30;
    if ((inNoonWindow || inMidnightWindow) && luminarySet.has('mercury')) {
      clockHarmonize = true;
      mods.push({
        id: 'sky-clock-window',
        name: '时钟星眨眼窗',
        delta: -1,
        category: 'sky',
        detail: '正午/零点时钟星摆动窗' + openVerb + '，水曜等价调和额外消解温差冲突'
      });
    }
  }

  if (!skyContext.ready) {
    return { mods, skyVolDelta, skyLossDelta, clockHarmonize, matrixLabel: null };
  }

  // 3) 4-Period x 5-Basic-Weather Matrix (active outdoors or when workshop sky window is open)
  const period = (skyContext.time && skyContext.time.period) || 'night';
  const weather = (skyContext.weatherType) || 'clear';
  const hasPlant = entries.some((e) => e.item.profile.domain === 'plant');
  let matrixLabel = null;
  const matrixStartIdx = mods.length;

  if (weather === 'clear') {
    if (period === 'morning') {
      matrixLabel = '破晓初晴';
      if (starNameSet.has('破晓星') || luminarySet.has('jupiter')) {
        mods.push({ id: 'sky-matrix-morning-clear', name: '破晓初晴顺风', delta: -1, category: 'sky', detail: '晨光澄明助益破晓星与草木凝萃' });
        skyLossDelta -= 10;
      }
    } else if (period === 'noon') {
      matrixLabel = '烈阳当空';
      const hasDayVisible = starNameSet.has('白极星') || starNameSet.has('渊瞳星') || starNameSet.has('炽炬星') || starNameSet.has('苍帝星');
      if (luminarySet.has('sun') || luminarySet.has('mars') || hasDayVisible) {
        mods.push({ id: 'sky-matrix-noon-clear', name: '烈阳直投共鸣', delta: -1, category: 'sky', detail: '白昼烈阳与昼显四极星同源顺风' });
      } else if (luminarySet.has('moon') && !luminarySet.has('sun') && !luminarySet.has('mars')) {
        mods.push({ id: 'sky-matrix-noon-moon', name: '昼光抑月', delta: 1, category: 'sky', detail: '烈阳当空压制纯月曜幻梦调剂' });
      }
    } else if (period === 'dusk') {
      matrixLabel = '金丝余晖';
      if (starNameSet.has('潜日星') || starNameSet.has('暮光星') || luminarySet.has('venus')) {
        mods.push({ id: 'sky-matrix-dusk-clear', name: '潜日金丝共鸣', delta: -1, category: 'sky', detail: '黄昏潜日气尾助益金曜与双相转化' });
      }
    } else {
      matrixLabel = '星河倒影';
      if (luminarySet.has('moon') || starNameSet.has('老银色星环')) {
        mods.push({ id: 'sky-matrix-night-clear', name: '星河倒影映' + vesselShort, delta: -1, category: 'sky', detail: '澄明夜空放大月曜与星环灵性共鸣' });
      }
    }
  } else if (weather === 'rain') {
    if (period === 'morning') {
      matrixLabel = '朝雨润木';
      if (hasPlant || luminarySet.has('jupiter') || luminarySet.has('mercury') || alchemySolvent === 'water') {
        mods.push({ id: 'sky-matrix-morning-rain', name: '朝雨润木顺风', delta: -1, category: 'sky', detail: '晨雨涤燥滋润草木与水相提露' });
        skyLossDelta -= 10;
      }
    } else if (period === 'noon') {
      matrixLabel = '白昼骤雨';
      if (luminarySet.has('mars')) {
        skyVolDelta -= 1;
        if (!sheltered) {
          mods.push({ id: 'sky-matrix-noon-rain-fire', name: '骤雨压焰', delta: 1, category: 'sky', detail: '露天骤雨压制猛火煅烧' });
          skyLossDelta += 16;
        }
      }
    } else if (period === 'dusk') {
      matrixLabel = '暮雨潇潇';
      if (starNameSet.has('后刻星') || luminarySet.has('moon') || disciplineId === 'cooking') {
        mods.push({ id: 'sky-matrix-dusk-rain', name: '暮雨收汁顺风', delta: -1, category: 'sky', detail: '暮雨沉静助益后刻锁效与慢熬' });
        skyLossDelta -= 10;
      }
    } else {
      matrixLabel = '夜雨涨潮';
      if (luminarySet.has('mercury') || luminarySet.has('moon')) {
        mods.push({ id: 'sky-matrix-night-rain', name: '夜雨潮汐解离', delta: -1, category: 'sky', detail: '夜雨引动水月潮汐' });
        skyLossDelta -= 10;
      } else if (luminarySet.has('mars') && disciplineId === 'forging' && !sheltered) {
        mods.push({ id: 'sky-matrix-night-rain-forge', name: '夜雨熄锻', delta: 2, category: 'sky', detail: '露天夜雨重压火锻炉温' });
        skyLossDelta += 16;
      }
    }
  } else if (weather === 'fog') {
    if (period === 'morning') {
      matrixLabel = '晨雾吃露';
      if (starNameSet.has('月坠') || luminarySet.has('moon') || luminarySet.has('mercury')) {
        skyLossDelta -= 12;
      }
    } else if (period === 'noon') {
      matrixLabel = '白雾迷阳';
      if (luminarySet.has('sun') && luminarySet.size === 1) {
        mods.push({ id: 'sky-matrix-noon-fog', name: '白雾遮阳', delta: 1, category: 'sky', detail: '白雾柔化并阻滞纯日曜直射' });
      }
    } else if (period === 'dusk') {
      matrixLabel = '暮霭沉沉';
      if (starNameSet.has('暮光星') || disciplineId === 'tailoring') {
        mods.push({ id: 'sky-matrix-dusk-fog', name: '暮霭敛息顺风', delta: -1, category: 'sky', detail: '暮雾助益暮光星与裁缝敛息织魔' });
        skyVolDelta -= 1;
      }
    } else {
      matrixLabel = '双子迷津';
      if (starNameSet.has('双子星') || starNameSet.has('银侍星') || starNameSet.has('渊瞳星')) {
        mods.push({ id: 'sky-matrix-night-fog', name: '双子迷津暗射', delta: -1, category: 'sky', detail: '夜雾共鸣双子、银侍与渊瞳折射' });
      }
    }
  } else if (weather === 'snow') {
    if (period === 'morning') {
      matrixLabel = '晓雪初凝';
      if (luminarySet.has('saturn')) skyLossDelta -= 8;
      if (luminarySet.has('mars') && !sheltered) {
        mods.push({ id: 'sky-matrix-morning-snow', name: '晓雪寒压', delta: 1, category: 'sky', detail: '露天晨雪压制火系温升' });
        skyLossDelta += 16;
      }
    } else if (period === 'noon') {
      matrixLabel = '白昼冰晶';
      if (starNameSet.has('白极星') || (disciplineId === 'forging' && luminarySet.has('saturn'))) {
        mods.push({ id: 'sky-matrix-noon-snow', name: '白极昼寒共鸣', delta: -1, category: 'sky', detail: '白极星昼间极亮助益冰淬锻造' });
        skyLossDelta -= 10;
      }
    } else if (period === 'dusk') {
      matrixLabel = '暮雪封' + vesselShort;
      if (starNameSet.has('守望星')) {
        mods.push({ id: 'sky-matrix-dusk-snow', name: '暮雪守望封存', delta: -1, category: 'sky', detail: '暮雪助益守望星封存定型' });
      }
    } else {
      matrixLabel = '银月霜帷';
      if (starNameSet.has('银月') || luminarySet.has('saturn')) {
        mods.push({ id: 'sky-matrix-night-snow', name: '银月霜帷凝晶', delta: -2, category: 'sky', detail: '雪夜银月极盛助益土曜凝晶' });
        skyLossDelta -= 10;
      } else if (luminarySet.has('mars') && !sheltered) {
        mods.push({ id: 'sky-matrix-night-snow-fire', name: '霜夜逆火', delta: 2, category: 'sky', detail: '露天雪夜强炼纯火逆天对冲' });
        skyLossDelta += 16;
      }
    }
  } else if (weather === 'thunder') {
    if (period === 'morning') {
      matrixLabel = '惊蛰破障';
      if (starNameSet.has('苍帝星') || starNameSet.has('前刻星')) {
        mods.push({ id: 'sky-matrix-morning-thunder', name: '惊蛰破障苏生', delta: -1, category: 'sky', detail: '晨雷激活苍帝与前刻破障生发' });
        skyVolDelta += 1;
      }
    } else if (period === 'noon') {
      matrixLabel = '旱天惊雷';
      if (starNameSet.has('炽炬星') || luminarySet.has('mars')) {
        mods.push({ id: 'sky-matrix-noon-thunder', name: '旱雷助炽', delta: -1, category: 'sky', detail: '旱天惊雷激发炽炬辉芒但' + tensionWord + '激增' });
        skyVolDelta += 2;
      }
    } else if (period === 'dusk') {
      matrixLabel = '暮雷裂云';
      skyVolDelta += 1;
    } else {
      matrixLabel = '紫魄惊电';
      if (starNameSet.has('紫魄星') || starNameSet.has('离调星')) {
        mods.push({ id: 'sky-matrix-night-thunder', name: '紫魄织电催化', delta: -1, category: 'sky', detail: '雷夜激发紫魄磁暴催化，' + tensionWord + '飙升' });
        skyVolDelta += 2;
      }
    }
  }

  if (sheltered) {
    mods.length = matrixStartIdx;
    skyVolDelta = 0;
    skyLossDelta = 0;
  }

  // 4) Highlighted Celestial Homology + Slot D [引星入器]
  const skyStars = [];
  if (Array.isArray(skyContext.activeSkyOccult)) {
    for (let i = 0; i < skyContext.activeSkyOccult.length; i++) {
      const act = skyContext.activeSkyOccult[i];
      if (act && Array.isArray(act.stars)) {
        for (let j = 0; j < act.stars.length; j++) {
          skyStars.push({ star: act.stars[j], sourceName: act.name });
        }
      }
    }
  }
  if (skyContext.ephemeris && Array.isArray(skyContext.ephemeris.highlightedStars)) {
    for (let i = 0; i < skyContext.ephemeris.highlightedStars.length; i++) {
      skyStars.push({ star: skyContext.ephemeris.highlightedStars[i], sourceName: '实时星历' });
    }
  }

  let bestHomology = null;
  let catalystSkyHook = null;
  for (let i = 0; i < skyStars.length; i++) {
    const candidate = skyStars[i];
    if (!candidate.star) continue;
    if (primarySecondaryStars.has(candidate.star.starName)) {
      const delta = candidate.star.tier === 'primary' ? -2 : -1;
      if (!bestHomology || delta < bestHomology.delta) {
        bestHomology = {
          starName: candidate.star.starName,
          tier: candidate.star.tier,
          sourceName: candidate.sourceName,
          delta
        };
      }
    } else if (catalystStars.has(candidate.star.starName) && !catalystSkyHook) {
      catalystSkyHook = {
        starName: candidate.star.starName,
        sourceName: candidate.sourceName
      };
    }
  }
  if (bestHomology) {
    mods.push({
      id: 'sky-homology',
      name: bestHomology.tier === 'primary' ? '天时主星同源' : '天时次星同源',
      delta: bestHomology.delta,
      category: 'sky',
      detail: bestHomology.sourceName + '与主副材共享【' + bestHomology.starName + '】星位共鸣'
    });
  } else if (catalystSkyHook) {
    mods.push({
      id: 'catalyst-sky-draw',
      name: '引星入器',
      delta: -1,
      category: 'sky',
      detail: '槽位 D ' + discShell.slots.catalyst.title + '强行牵引【' + catalystSkyHook.starName + '】当夜星辉入' + vesselShort
    });
  }

  // 5) Three Moons Tide & Silver Moon "Bow and Wings" Crescent Wonder
  const threeMoons = skyContext.ephemeris && skyContext.ephemeris.threeMoons;
  if (threeMoons) {
    if (threeMoons.redMoon && threeMoons.redMoon.tidalStrength >= 1) {
      if (luminarySet.has('mars') || (luminarySet.has('sun') && avgTemp >= 0.8)) {
        mods.push({
          id: 'tide-red-moon-boost',
          name: '赤月潮汐增幅',
          delta: -1,
          category: 'tide',
          detail: '赤月盈满（' + (threeMoons.redMoon.phaseText || '潮涨') + '）助燃火系熔炼与烈性调剂'
        });
      } else if (!luminarySet.has('mars') && !luminarySet.has('sun') && avgTemp <= -1.2) {
        mods.push({
          id: 'tide-red-moon-counter',
          name: '赤月逆潮',
          delta: 1,
          category: 'tide',
          detail: '赤月盈满热潮牵制纯寒霜凝晶'
        });
      }
    }
    if (threeMoons.silverMoon) {
      const sIllum = Number(threeMoons.silverMoon.illum);
      const isBowAndWings = Number.isFinite(sIllum) && sIllum >= 5 && sIllum <= 25;
      if (threeMoons.silverMoon.tidalStrength >= 1 && (luminarySet.has('saturn') || avgTemp <= -1)) {
        mods.push({
          id: 'tide-silver-moon-boost',
          name: '银月潮汐同源',
          delta: -1,
          category: 'tide',
          detail: '银月盈满（' + (threeMoons.silverMoon.phaseText || '潮涨') + '）助益凝晶与冷淬'
        });
      } else if (isBowAndWings && (starNameSet.has('银月') || disciplineId === 'tailoring' || disciplineId === 'forging')) {
        mods.push({
          id: 'sky-silver-bow-wings',
          name: '银月奇观·弓与翼',
          delta: -1,
          category: 'tide',
          detail: '残月南北冰蓝羽翼辉光助益冷淬与轻盈织魔'
        });
      }
    }
    if (threeMoons.cyanMoon && threeMoons.cyanMoon.tidalStrength >= 1) {
      if (luminarySet.has('jupiter') || hasPlant || disciplineId === 'cooking' || disciplineId === 'tailoring') {
        mods.push({
          id: 'tide-cyan-moon-boost',
          name: '青月潮汐滋养',
          delta: -1,
          category: 'tide',
          detail: '青月盈满（' + (threeMoons.cyanMoon.phaseText || '潮涨') + '）滋养草木灵韵与生机'
        });
      }
    }
  }

  // 6) Sky-season special: 天帷星 meteor shower in April/October
  const month = skyContext.time && Number.isFinite(skyContext.time.month) ? skyContext.time.month : null;
  if ((month === 4 || month === 10) && starNameSet.has('天帷星')) {
    mods.push({
      id: 'sky-comet-meteor-season',
      name: '天帷双流星雨季',
      delta: -2,
      category: 'sky',
      detail: '4月/10月天帷彗尾流星雨季爆发强共鸣'
    });
    skyVolDelta += 1;
  }

  // 7) Extreme Weather Counter-Hedge (only when outside sanctuary or window open)
  if (!sheltered && Array.isArray(skyContext.activeSkyOccult)) {
    const hasBlizzard = skyContext.activeSkyOccult.some((a) => a && a.extremeTag === 'blizzard');
    const hasScorch = skyContext.activeSkyOccult.some((a) => a && a.extremeTag === 'scorch');
    if (hasBlizzard && avgTemp >= 1.4 && !luminarySet.has('saturn')) {
      mods.push({
        id: 'sky-counter-blizzard',
        name: '逆天象对冲（严寒压火）',
        delta: 2,
        category: 'sky',
        detail: '露天酷寒天象下强造纯火/日曜造物，' + discShell.vesselStatusTitle + '受压'
      });
      skyLossDelta += 16;
    } else if (hasScorch && avgTemp <= -1.2 && !luminarySet.has('mars') && !luminarySet.has('sun')) {
      mods.push({
        id: 'sky-counter-scorch',
        name: '逆天象对冲（酷暑融霜）',
        delta: 2,
        category: 'sky',
        detail: '露天酷暑炙烤天象下强凝寒霜造物，霜晶易散'
      });
      skyLossDelta += 16;
    }
  }

  // Apply sanctuary shelter policy: shield adverse weather (+dc) and soften favorable sky to mild -1 max
  const finalMods = [];
  let runningSkyDc = 0;
  for (let i = 0; i < mods.length; i++) {
    const m = { ...mods[i] };
    if (sheltered) {
      if (m.delta > 0) {
        // Sanctuary blocks adverse weather DC penalty (minor loss +4 only)
        if (skyLossDelta > 4) skyLossDelta = 4;
        continue;
      }
      if (m.delta < -1) m.delta = -1;
    }
    // Enforce global sky DC cap [-2, +2] (or [-1, 0] under sanctuary)
    const minCap = sheltered ? -1 : -2;
    const maxCap = sheltered ? 0 : 2;
    const clampedNext = aocClamp(runningSkyDc + m.delta, minCap, maxCap);
    const applied = clampedNext - runningSkyDc;
    if (applied !== 0) {
      m.delta = applied;
      runningSkyDc = clampedNext;
      finalMods.push(m);
    }
  }

  return {
    mods: finalMods,
    skyVolDelta,
    skyLossDelta,
    clockHarmonize,
    matrixLabel,
    sheltered
  };
}

// Compare the same operator with A/B alone and with each auxiliary slot separately.
// Only newly enabled favorable work is attenuated; an unrelated auxiliary cannot tax A/B.
function weightAuxiliaryOperators(modifiers, auxiliaries, rescore) {
  const c = auxiliaries.medium;
  const d = auxiliaries.catalyst;
  if ((!c.length || c.every((part) => part.eta === 1)) && (!d.length || d.every((part) => part.eta === 1))) {
    return modifiers;
  }
  const toMap = (list) => new Map(list.map((op) => [op.id, op.delta]));
  const coreModifiers = rescore([], []);
  const core = toMap(coreModifiers);
  const withC = c.length && d.length ? toMap(rescore(c, [])) : null;
  const withD = c.length && d.length ? toMap(rescore([], d)) : null;
  const eta = (parts) => parts.length ? Math.min(...parts.map((part) => part.eta)) : 1;
  const etaC = eta(c);
  const etaD = eta(d);
  const weightCredit = (id, full, score) => {
    const cOnly = withC ? aocClamp(score(withC.get(id) || 0), 0, full) : (c.length ? full : 0);
    const dOnly = withD ? aocClamp(score(withD.get(id) || 0), 0, full) : (d.length ? full : 0);
    // Average the two insertion orders. Jointly enabled credit uses the weaker link,
    // so a high-tier partner cannot launder a low-tier slot's contribution.
    const shared = Math.max(0, full - Math.max(cOnly, dOnly));
    const cCredit = (full + cOnly - dOnly - shared) / 2;
    const dCredit = full - cCredit - shared;
    return cCredit * etaC + dCredit * etaD + shared * Math.min(etaC, etaD);
  };
  const weighted = modifiers.map((op) => {
    if (op.delta >= 0) return op;
    const ab = Math.min(-op.delta, Math.max(0, -(core.get(op.id) || 0)));
    const delta = -aocRound2(ab + weightCredit(op.id, -op.delta - ab, (value) => -value - ab));
    return delta === op.delta ? op : { ...op, delta, unscaledDelta: op.delta };
  });
  const fullScores = toMap(modifiers);
  for (const op of coreModifiers) {
    // An under-tier bridge cannot erase an A/B conflict at full strength either.
    // Sky caps are a separate policy; do not recreate discarded weather penalties.
    if (op.delta <= 0 || op.category === 'sky' || op.category === 'tide') continue;
    const removed = op.delta - Math.max(0, fullScores.get(op.id) || 0);
    if (removed <= 0) continue;
    const delta = aocRound2(removed - weightCredit(op.id, removed, (value) => op.delta - Math.max(0, value)));
    if (delta > 0) weighted.push({
      ...op, id: op.id + '-residual', delta, name: op.name + '·余阻', detail: '跨阶辅媒未能完全化解原有主副冲突'
    });
  }
  return weighted;
}

function settleMaterialResistance(params) {
  const { entries, quality, hasOccultInput, hasBothCoreSlots, rawScore, rawOperatorScore, severe, volatility, polarization } = params;
  const scaling = TIER_SCALING_TABLE[quality.tier - 1];
  const canTune = hasOccultInput && hasBothCoreSlots;
  const nonPolarScore = aocRound2(rawScore - (polarization ? polarization.dcDelta : 0));
  const aligned = canTune && !severe && nonPolarScore <= 0;
  const harmonySpan = polarization ? POLAR_HARMONY_SCORE : FULL_HARMONY_SCORE;
  const harmony = aligned ? aocClamp(-nonPolarScore / harmonySpan, 0, 1) : 0;
  const tameABRate = scaling.tameABMax * harmony * (polarization || volatility >= 4 ? 0.5 : 1);
  const auxExemptRate = aligned ? AUX_EXEMPT_RATE : (canTune && !severe && nonPolarScore > 0 ? 0.5 : 0);
  const materials = entries.map(({ slotKey, slotIndex, item }) => {
    const itemTier = getQualityInfo(item.quality).tier;
    const tier = TIER_SCALING_TABLE[itemTier - 1];
    const parsedMaterialDc = Number.isSafeInteger(item.parsedMaterialDc) ? item.parsedMaterialDc : null;
    const isAuxiliary = isAuxiliarySlot(slotKey);
    const eta = isAuxiliary ? auxiliaryOutputFactor(quality.tier, itemTier) : 1;
    const resistance = parsedMaterialDc == null ? tier.anchor : Math.max(0, parsedMaterialDc);
    return {
      slotKey,
      slotIndex,
      itemTier,
      parsedMaterialDc,
      source: parsedMaterialDc != null ? 'explicit' : (isAuxiliary ? 'uncalibrated' : 'anchor'),
      eta,
      resistance: isAuxiliary && parsedMaterialDc == null ? null : resistance,
      // Anchors estimate taming but only the protocol minimum can fund the floor.
      minimumResistance: parsedMaterialDc != null
        ? Math.max(0, parsedMaterialDc)
        : (isAuxiliary ? 0 : tier.minimumResistance),
      estimatedAdjustment: isAuxiliary
        ? (parsedMaterialDc == null ? 0 : Math.min(resistance, Math.round(resistance * auxExemptRate * eta)))
        : resistance * tameABRate
    };
  });
  const ab = materials.filter((m) => !isAuxiliarySlot(m.slotKey));
  const aux = materials.filter((m) => isAuxiliarySlot(m.slotKey));
  const sum = (items, key) => items.reduce((total, item) => total + item[key], 0);
  // Widen high-tier favorable operator output across reachable harmony span (polarized routes
  // structurally forfeit Golden Bridge and Sublimation/Distillation, leaving POLAR_HARMONY_SCORE).
  const ritualStrength = Math.max(1, -scaling.ritualCap / harmonySpan);
  const backlashRatio = severe || nonPolarScore > 0
    ? aocClamp(nonPolarScore / 4, severe ? 0.5 : 0, 1)
    : 0;
  const backlashDc = canTune && backlashRatio > 0
    ? Math.round(materials.reduce((total, m) => total + (m.itemTier >= 4 ?
      (m.resistance ?? TIER_SCALING_TABLE[m.itemTier - 1].anchor) * (m.itemTier + 2) / 32 : 0), 0) * backlashRatio)
    : 0;
  const ritualRaw = (nonPolarScore < 0
    ? -Math.round(-nonPolarScore * ritualStrength)
    : Math.round(nonPolarScore)) + (polarization ? polarization.dcDelta : 0) + backlashDc;
  const abTame = Math.round(sum(ab, 'estimatedAdjustment'));
  const auxExempt = sum(aux, 'estimatedAdjustment');
  const ritualDcMod = aocClamp(ritualRaw, scaling.ritualCap, scaling.backlashCap);
  const coreDcBefore = quality.baseDc + sum(ab, 'minimumResistance');
  const materialDcBefore = coreDcBefore + sum(aux, 'minimumResistance');
  const coreBudget = Math.max(0, coreDcBefore - scaling.finalDcFloor);
  const preFloorMod = ritualDcMod - abTame - auxExempt;
  // C/D resistance pays only for its own exemption, never for extra core reductions.
  const minDcMod = Math.max(-Math.min(coreBudget, -scaling.ritualCap + abTame) - auxExempt,
    Math.min(0, scaling.finalDcFloor - materialDcBefore));
  // If the unmodified DC itself falls short (e.g. a blueprint with off-tier inputs),
  // apply the hard floor at settlement, not as an occult backlash on a neutral recipe.
  const dcMod = Math.max(preFloorMod, minDcMod) || 0;
  const rawDcMod = ritualRaw - abTame - auxExempt;
  const estimatedFinalDc = quality.baseDc + materials.reduce((total, m) =>
    total + (m.resistance ?? 0), 0) + dcMod;
  return {
    dcMod,
    rawDcMod,
    minDcMod,
    maxDcMod: scaling.backlashCap,
    dcFloor: scaling.finalDcFloor,
    finalDcFloor: scaling.finalDcFloor,
    wasClamped: ritualRaw !== ritualDcMod || dcMod !== preFloorMod,
    clampNote: dcMod !== preFloorMod ? quality.id + '保底护栏：本盘最多降至 DC ' + dcMod
      : ritualRaw < scaling.ritualCap ? quality.id + '仪式护栏：最多降至 DC ' + scaling.ritualCap
        : ritualRaw > scaling.backlashCap ? quality.id + '反噬护栏：封顶 DC +' + scaling.backlashCap : null,
    dcBreakdown: {
      rawOperatorScore,
      rawScore,
      nonPolarScore,
      backlashRatio,
      ritualDcMod,
      backlashDc,
      harmony,
      tameABRate,
      abTameDc: abTame,
      auxCalibratedExemptDc: auxExempt,
      auxExemptRate,
      auxUncalibratedSlots: auxExemptRate > 0 ? aux.filter((m) => m.parsedMaterialDc == null)
        .filter((m) => m.itemTier > 1)
        .map(({ slotKey, slotIndex, eta }) => {
          const exemptRate = aocRound2(auxExemptRate * eta);
          const exemptPercent = Math.round(exemptRate * 100);
          return { slotKey, slotIndex, eta, exemptPercent, exemptRate };
        })
        .filter((m) => m.exemptPercent > 0) : [],
      floorAdjustmentDc: dcMod - preFloorMod,
      estimatedFinalDc: Math.max(scaling.finalDcFloor, estimatedFinalDc),
      conservativeFinalDc: Math.max(scaling.finalDcFloor, materialDcBefore + dcMod),
      materials
    }
  };
}

function evaluateCraftingReaction(input) {
  return evaluateReactionPass(input, false);
}

function evaluateReactionPass(input, modifiersOnly) {
  const disciplineId = (input && input.discipline && CRAFT_DISCIPLINES[input.discipline])
    ? input.discipline
    : 'alchemy';
  const discipline = CRAFT_DISCIPLINES[disciplineId];
  const craftTier = input && input.craftTier === 'semi' ? 'semi' : 'final';
  const slots = (input && input.slots) || {};
  const skyContext = (input && input.skyContext) || null;
  const openSkyWindow = Boolean(input && input.openSkyWindow);
  const quantity = Math.max(1, parseInt(input && input.quantity, 10) || 1);
  const hasBlueprint = Boolean(input && input.hasBlueprint);
  const hasVerifiedSelfRecipe = Boolean(input && input.hasVerifiedSelfRecipe);
  const actorStats = (input && input.actorStats) || null;
  const craftCredentials = (input && input.craftCredentials) || null;
  const actorGrimoire = (input && input.actorGrimoire) || null;
  const alchemySolvent = input && input.alchemySolvent === 'oil' ? 'oil' : 'water';

  const entries = collectSlotEntries(slots, disciplineId);
  const primaryList = normalizeSlotItems(slots.primary).filter((it) => it && it.profile);
  const secondaryList = normalizeSlotItems(slots.secondary).filter((it) => it && it.profile);
  const mediumList = normalizeSlotItems(slots.medium).filter((it) => it && it.profile);
  const catalystList = normalizeSlotItems(slots.catalyst).filter((it) => it && it.profile);

  const primary = primaryList[0] || null;
  const secondary = secondaryList[0] || null;
  const medium = mediumList[0] || null;
  const catalyst = catalystList[0] || null;

  // Determine requested target quality & multi-item same-quality dual-material iron law (Rule D)
  const primaryQ = primary ? (primary.quality || '普通') : '普通';
  const secondaryQ = secondary ? (secondary.quality || primaryQ) : null;
  const requestedQuality = (input && input.targetQuality) || primaryQ;
  const requestedTier = getQualityInfo(requestedQuality).tier;
  const primaryTier = getQualityInfo(primaryQ).tier;

  const abcPool = [...primaryList, ...secondaryList, ...mediumList];
  const qualifiedDistinctBaseIds = new Set();
  for (let i = 0; i < abcPool.length; i++) {
    const it = abcPool[i];
    if (getQualityInfo(it.quality || '普通').tier >= requestedTier) {
      qualifiedDistinctBaseIds.add(resolveBaseProfileId(it));
    }
  }
  const hasBothCoreSlots = Boolean(primary && secondary);
  const sameQualityMet = (hasBlueprint || hasVerifiedSelfRecipe)
    ? true
    : (hasBothCoreSlots && primaryTier >= requestedTier && qualifiedDistinctBaseIds.size >= 2);

  let effectiveQuality = requestedQuality;
  let downgradeWarning = null;
  if (!hasBothCoreSlots) {
    downgradeWarning = '半成品/成品需至少投入主材与副材各 1 份，否则无法完整触发配伍。';
  } else if (!sameQualityMet) {
    const lowerQ = getLowerQuality(primaryQ, secondaryQ);
    effectiveQuality = lowerQ !== requestedQuality ? lowerQ : downgradeQualityByOne(requestedQuality);
    downgradeWarning = '同品质投入物不足 2 种不同基底材料（主材[' + primaryQ + '] / 副材[' + secondaryQ + ']）：按原版协议产出品质将自动降级为[' + effectiveQuality + ']';
  }

  const effectiveQualityInfo = getQualityInfo(effectiveQuality);

  // Check [史诗]+ controlled material license requirement
  const controlledItems = entries
    .filter((e) => getQualityInfo(e.item.quality || '普通').controlled)
    .map((e) => (e.item.displayName || e.item.profile.name) + '(' + (e.item.quality || '史诗') + ')');
  const controlledLicenseWarning = (effectiveQualityInfo.controlled || controlledItems.length > 0)
    ? '涉及[史诗]+ 管制材料或目标品质（' + (controlledItems.join('、') || effectiveQuality) + '），按原版协议需确认协会/公会管制许可与徽记前置。'
    : null;

  // Check blueprint / verified self-recipe batch restriction
  const effectiveQuantity = (craftTier === 'final' && !hasBlueprint && !hasVerifiedSelfRecipe) ? 1 : quantity;
  const blueprintWarning = (craftTier === 'final' && quantity > 1 && !hasBlueprint && !hasVerifiedSelfRecipe)
    ? '无对应图纸或已认证自研秘方时，成品强制单件制作（已按 1 件计算）。'
    : null;

  // Aggregate TriPrima & Field with multi-item decay & cross-slot dedup (Section 6.3 Rules A/B/C)
  let sumS = 0;
  let sumM = 0;
  let sumL = 0;
  let tempWeightedSum = 0;
  let fluxWeightedSum = 0;
  let totalFieldWeight = 0;
  let dryPenaltyReduction = 0;
  let hasPreprocessed = false;

  const seenBaseProfileIds = new Map(); // baseProfileId -> first slotKey
  const starBaseIdMap = new Map(); // starName -> Set(baseProfileId)
  const starInfoSet = new Map(); // starName -> StarLexiconEntry
  const luminarySet = new Set();
  const primarySecondaryStars = new Set();
  const catalystStars = new Set();
  const distinctOccultBaseIds = new Set();
  const slotAgg = {
    primary: { s: 0, m: 0, l: 0, temp: 0, flux: 0, w: 0, leadLum: null, leadStar: null, stars: [] },
    secondary: { s: 0, m: 0, l: 0, temp: 0, flux: 0, w: 0, leadLum: null, leadStar: null, stars: [] },
    medium: { s: 0, m: 0, l: 0, temp: 0, flux: 0, w: 0, leadLum: null, leadStar: null, stars: [] },
    catalyst: { s: 0, m: 0, l: 0, temp: 0, flux: 0, w: 0, leadLum: null, leadStar: null, stars: [] }
  };

  let craftLossDelta = 0;
  let starTraitsTriggered = [];

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const { slotKey, slotIndex, slotCount, item } = e;
    const p = item.profile;
    const isPlain = p.domain === 'plain';
    const baseId = resolveBaseProfileId(item);

    const firstSlot = seenBaseProfileIds.get(baseId);
    const isCrossSlotDuplicate = Boolean(firstSlot && firstSlot !== slotKey);
    if (!firstSlot) seenBaseProfileIds.set(baseId, slotKey);

    const slotBaseW = SLOT_WEIGHTS[slotKey] || 0.75;
    const gamma = IN_SLOT_GAMMA[Math.min(slotIndex, IN_SLOT_GAMMA.length - 1)] || 0.30;
    const denom = 1 + 0.35 * Math.max(0, slotCount - 1);
    const useQty = Math.max(1, parseInt(item.useQty || 1, 10) || 1);
    const doseFactor = 1 + 0.10 * Math.min(2, Math.log2(useQty));
    const dupAttenuation = isCrossSlotDuplicate ? 0.20 : 1.0;

    let plantFactor = 1.0;
    const stars = isPlain ? [] : (Array.isArray(p.stars) ? p.stars : []);
    if (!isPlain && p.domain === 'plant' && stars.some((st) => st.starName === '青月')) {
      plantFactor = 1.15;
    }

    const effW = (slotBaseW * gamma / denom) * doseFactor * dupAttenuation * plantFactor;

    const tp = isPlain ? { sulfur: 0, mercury: 0, salt: 0 } : (p.triPrima || { sulfur: 0, mercury: 0, salt: 0 });
    const fld = getProfileField(p);

    const addS = tp.sulfur * effW;
    const addM = tp.mercury * effW;
    const addL = tp.salt * effW;

    sumS += addS;
    sumM += addM;
    sumL += addL;

    if (!isPlain) {
      distinctOccultBaseIds.add(baseId);
      tempWeightedSum += fld.temp * effW;
      fluxWeightedSum += fld.flux * effW;
      totalFieldWeight += effW;

      const agg = slotAgg[slotKey];
      agg.s += addS;
      agg.m += addM;
      agg.l += addL;
      agg.temp += fld.temp * effW;
      agg.flux += fld.flux * effW;
      agg.w += effW;
      if (!agg.leadStar && stars[0]) {
        agg.leadStar = stars[0].starName;
        agg.leadLum = stars[0].luminary;
      }
      for (let j = 0; j < stars.length; j++) {
        agg.stars.push(stars[j]);
      }
    }

    if (item.preprocessMeta && item.preprocessMeta.applied) {
      hasPreprocessed = true;
      dryPenaltyReduction = Math.max(dryPenaltyReduction, item.preprocessMeta.dryPenaltyReduction || 0.15);
    }

    for (let j = 0; j < stars.length; j++) {
      const st = stars[j];
      const info = getStarInfo(st.starName);
      luminarySet.add(st.luminary);
      if (info) starInfoSet.set(st.starName, info);
      // Cross-slot duplicate same baseProfileId MUST NOT count toward star resonance
      if (!isCrossSlotDuplicate) {
        if (!starBaseIdMap.has(st.starName)) {
          starBaseIdMap.set(st.starName, new Set());
        }
        starBaseIdMap.get(st.starName).add(baseId);
      }
      if (slotKey === 'primary' || slotKey === 'secondary') {
        primarySecondaryStars.add(st.starName);
      }
      if (slotKey === 'catalyst') {
        catalystStars.add(st.starName);
      }
    }
  }

  // Finalize per-slot weighted temp/flux
  const slotKeys = ['primary', 'secondary', 'medium', 'catalyst'];
  for (let i = 0; i < slotKeys.length; i++) {
    const a = slotAgg[slotKeys[i]];
    if (a.w > 0) {
      a.temp = aocRound2(a.temp / a.w);
      a.flux = aocRound2(a.flux / a.w);
    }
  }

  const count = entries.length;
  const occultEntryCount = entries.filter((e) => e.item.profile.domain !== 'plain').length;
  const hasOccultInput = occultEntryCount > 0;
  const totalTri = aocRound2(sumS + sumM + sumL);
  const sulfurRatio = totalTri > 0 ? aocRound2(sumS / totalTri) : 0;
  const mercuryRatio = totalTri > 0 ? aocRound2(sumM / totalTri) : 0;
  const saltRatio = totalTri > 0 ? aocRound2(sumL / totalTri) : 0;
  const avgTemp = totalFieldWeight > 0 ? aocRound2(tempWeightedSum / totalFieldWeight) : 0;
  const avgFlux = totalFieldWeight > 0 ? aocRound2(fluxWeightedSum / totalFieldWeight) : 0;

  const operators = [];
  let volatility = 0;
  let isInverted = false;
  let isSwappedAB = false;
  let isDryStagnant = false;
  let isThermalClash = false;
  let isThermalSublimated = false;
  let isCookingTaboo = false;
  let hasOverload = false;
  let hasGoldenBridge = false;
  let polarization = null;
  let mutationKind = hasOccultInput ? 'CONJUNCTION' : 'PLAIN';
  let directedSubstate = null;

  // Compute A -> B directed gradients
  const hasA = slotAgg.primary.w > 0;
  const hasB = slotAgg.secondary.w > 0;
  let deltaTemp = (hasA && hasB) ? aocRound2(slotAgg.secondary.temp - slotAgg.primary.temp) : 0;
  let deltaFlux = (hasA && hasB) ? aocRound2(slotAgg.secondary.flux - slotAgg.primary.flux) : 0;
  const spanT = (hasA && hasB) ? aocRound2(Math.abs(deltaTemp)) : 0;
  const spanF = (hasA && hasB) ? aocRound2(Math.abs(deltaFlux)) : 0;

  // Evaluate Sky & v5.280 Ephemeris Matrix early (provides clockHarmonize and sky modifiers)
  const starNameSet = new Set(starInfoSet.keys());
  const skyEval = hasOccultInput
    ? evaluateSkyMatrix({
        skyContext,
        openSkyWindow,
        luminarySet,
        starNameSet,
        primarySecondaryStars,
        catalystStars,
        entries,
        disciplineId,
        avgTemp,
        alchemySolvent
      })
    : { mods: [], skyVolDelta: 0, skyLossDelta: 0, clockHarmonize: false, matrixLabel: null, sheltered: true };

  const skyModifiers = skyEval.mods;
  volatility += skyEval.skyVolDelta;

  if (count > 0 && hasOccultInput) {
    // 1) Determine 7x7 Phase Mutation from Slot A (Matrix) & Slot B (Intruder)
    const lumA = slotAgg.primary.leadLum;
    const lumB = slotAgg.secondary.leadLum;
    const starAInfo = getStarInfo(slotAgg.primary.leadStar);
    const starBInfo = getStarInfo(slotAgg.secondary.leadStar);

    mutationKind = lookupLuminaryPairPhase(lumA, lumB);
    const shell = getDisciplineShell(disciplineId);
    const tensionWord = shell.tensionLabel || '炉压';
    const phaseMeta = resolvePhaseMetaForDiscipline(mutationKind, disciplineId);

    // D Slot [主客换位] via 双子星 flips (deltaTemp, deltaFlux) before directed evaluation
    const hasGeminiInD = slotAgg.catalyst.stars.some((st) => {
      const info = getStarInfo(st.starName);
      return Boolean(info && info.swapABCapable);
    });
    if (hasGeminiInD && hasA && hasB) {
      isSwappedAB = true;
      deltaTemp = aocRound2(-deltaTemp);
      deltaFlux = aocRound2(-deltaFlux);
      operators.push({
        id: 'gemini-swap-ab',
        name: '双子主客换位',
        delta: 0,
        category: 'operator',
        detail: '槽位 D 双子星倒转主副张量梯度，令客相反客为主'
      });
      starTraitsTriggered.push('主客换位');
    }

    // 2) C Slot Differential Bridge vs Over-Dilution
    const hasC = slotAgg.medium.w > 0;
    const abMinT = Math.min(slotAgg.primary.temp, slotAgg.secondary.temp);
    const abMaxT = Math.max(slotAgg.primary.temp, slotAgg.secondary.temp);
    const cInBetweenTemp = hasC && slotAgg.medium.temp >= (abMinT - 0.5) && slotAgg.medium.temp <= (abMaxT + 0.5);
    const abTotal = slotAgg.primary.s + slotAgg.primary.m + slotAgg.primary.l +
      slotAgg.secondary.s + slotAgg.secondary.m + slotAgg.secondary.l;
    const abS = slotAgg.primary.s + slotAgg.secondary.s;
    const abM = slotAgg.primary.m + slotAgg.secondary.m;
    const abL = slotAgg.primary.l + slotAgg.secondary.l;
    const abMRatio = abTotal > 0 ? abM / abTotal : 0;
    const minPrimaVal = Math.min(abS, abM, abL);
    const cFillsWeakest = hasC && (
      (minPrimaVal === abS && slotAgg.medium.s >= 0.45) ||
      (minPrimaVal === abM && slotAgg.medium.m >= 0.45) ||
      (minPrimaVal === abL && slotAgg.medium.l >= 0.45)
    );
    const cHasBridgeLum = slotAgg.medium.stars.some(
      (st) => st.luminary === 'mercury' || st.luminary === 'jupiter' || st.luminary === 'venus'
    );

    const thermalBufferReduction = (starInfoSet.has('苍冕星') ? 1 : 0) + (skyEval.clockHarmonize ? 1 : 0);
    const effectiveSpanT = Math.max(0, aocRound2(spanT - thermalBufferReduction * 0.8));
    const isHighTension = mutationKind === 'SUBLIMATION' || effectiveSpanT >= 3.5 || spanF >= 3.5;

    if (isHighTension) {
      if (hasC && (cInBetweenTemp || cFillsWeakest || cHasBridgeLum)) {
        isThermalSublimated = true;
        mutationKind = 'SUBLIMATION';
        const subMeta = resolvePhaseMetaForDiscipline('SUBLIMATION', disciplineId);
        operators.push({
          id: 'phase-sublimation-bridge',
          name: '相变·' + subMeta.name,
          delta: -2,
          category: 'phase',
          detail: '槽位 C ' + shell.slots.medium.title + '化解张力（温差 ' + spanT + ' / 熵差 ' + spanF + '），化克为生'
        });
        volatility += 1;
      } else {
        isThermalClash = true;
        operators.push({
          id: 'phase-thermal-clash',
          name: '寒热熵流激突',
          delta: 3,
          category: 'phase',
          detail: '主副张力过大（温差 ' + spanT + ' / 熵差 ' + spanF + '）且缺 C 槽中和桥接，' + tensionWord + '陡升'
        });
        volatility += 3;
      }
    } else if (hasA && hasB) {
      operators.push({
        id: 'phase-' + mutationKind.toLowerCase(),
        name: '相变·' + phaseMeta.name,
        delta: phaseMeta.baseDc,
        category: 'phase',
        detail: (LUMINARIES[lumA] ? LUMINARIES[lumA].name : '') + '基底 -> ' +
          (LUMINARIES[lumB] ? LUMINARIES[lumB].name : '') + '客相：' + phaseMeta.motif
      });
      volatility += phaseMeta.baseVol;

      // Over-dilution penalty when adding pure mercury/water C to already smooth high-mercury A+B
      if (hasC && spanT <= 1.5 && abMRatio >= 0.45 && slotAgg.medium.m >= 0.5 && slotAgg.medium.s < 0.2 && slotAgg.medium.l < 0.2) {
        const diluteName = disciplineId === 'forging'
          ? '过淬软刃'
          : (disciplineId === 'cooking' ? '汤宽味寡' : (disciplineId === 'tailoring' ? '浸染过滑' : '过稀冲淡'));
        const diluteDetail = disciplineId === 'forging'
          ? '胚骨本已柔韧低张力，过量淬冷媒反致刃口偏软'
          : (disciplineId === 'cooking'
            ? '食材底味本已清润柔和，再添纯清汤反致鲜味寡淡'
            : (disciplineId === 'tailoring'
              ? '布面丝性本已柔顺低张力，过量浸染反致锁边发滑'
              : '主副配伍本已柔润低张力，再灌纯灵媒反致药性冲淡'));
        operators.push({
          id: 'medium-over-dilution',
          name: diluteName,
          delta: 1,
          category: 'operator',
          detail: diluteDetail
        });
      }
    }

    // 3) Directed A -> B Substate (breaks A/B symmetry!)
    if (hasA && hasB) {
      const matrixTag = (starAInfo ? starAInfo.starName : (lumA || '主')) + '->' + (starBInfo ? starBInfo.starName : (lumB || '副'));
      if (deltaTemp >= 2.2) {
        directedSubstate = {
          id: 'cold-core-fire',
          label: '寒髓蓄焰',
          vector: matrixTag,
          note: '寒底锁住烈火客相，内敛蓄爆、触之惊雷'
        };
        volatility += 1;
        operators.push({
          id: 'directed-cold-core-fire',
          name: '有向·寒髓蓄焰',
          delta: 0,
          category: 'directed',
          detail: 'A 槽寒底包裹 B 槽烈焰（ΔTemp=' + deltaTemp + '），内蓄高爆张力'
        });
      } else if (deltaTemp <= -2.2) {
        directedSubstate = {
          id: 'quench-shatter',
          label: '骤冷惊裂',
          vector: matrixTag,
          note: '烈火底座骤浇极寒，锋锐易碎、寒芒刺骨'
        };
        volatility += 2;
        operators.push({
          id: 'directed-quench-shatter',
          name: '有向·骤冷惊裂',
          delta: 1,
          category: 'directed',
          detail: 'A 槽炽底骤遇 B 槽极寒（ΔTemp=' + deltaTemp + '），急冷脆裂增难'
        });
      } else if (deltaFlux >= 2.0) {
        directedSubstate = {
          id: 'calm-stirred',
          label: '静水惊澜',
          vector: matrixTag,
          note: '稳态母相被高熵客相惊醒，灵韵涌动外发'
        };
        volatility += 1;
      } else if (deltaFlux <= -2.0) {
        const tameVerb = disciplineId === 'forging'
          ? '锤息归稳'
          : (disciplineId === 'cooking' ? '火候归稳' : (disciplineId === 'tailoring' ? '走梭归稳' : '控火转稳'));
        directedSubstate = {
          id: 'chaos-tamed',
          label: '驭狂归律',
          vector: matrixTag,
          note: '躁动母相被精密客相驯服收束，' + tameVerb
        };
        operators.push({
          id: 'directed-chaos-tamed',
          name: '有向·驭狂归律',
          delta: -1,
          category: 'directed',
          detail: 'B 槽精密低熵驯服 A 槽躁动母相（ΔFlux=' + deltaFlux + '），' + tameVerb
        });
      } else {
        directedSubstate = {
          id: 'matrix-' + (starAInfo ? starAInfo.starTrait : 'steady'),
          label: (starAInfo ? starAInfo.traitLabel : '母相定型') + '承底',
          vector: matrixTag,
          note: '以' + (starAInfo ? starAInfo.starName : '主材') + '为母相骨架牵引客相入器'
        };
      }
    }

    // 4) Narrowed TriPrima Golden Bridge (-2) vs Dry Stagnation (+2)
    const bridgeBonus = starInfoSet.has('钟摆星') ? 0.07 : 0;
    const inGoldenBand =
      sumS >= 0.6 && sumM >= 0.6 && sumL >= 0.6 &&
      sulfurRatio >= (0.26 - bridgeBonus * 0.5) && sulfurRatio <= (0.44 + bridgeBonus * 0.5) &&
      mercuryRatio >= (0.26 - bridgeBonus) && mercuryRatio <= (0.44 + bridgeBonus) &&
      saltRatio >= (0.22 - bridgeBonus * 0.5) && saltRatio <= (0.42 + bridgeBonus * 0.5);

    if (inGoldenBand) {
      hasGoldenBridge = true;
      operators.push({
        id: 'triprima-harmony',
        name: '三原素圆融',
        delta: -2,
        category: 'operator',
        detail: '硫(' + Math.round(sulfurRatio * 100) + '%)·汞(' + Math.round(mercuryRatio * 100) + '%)·盐(' + Math.round(saltRatio * 100) + '%)落入' + shell.goldenBandTitle + '均衡区间'
      });
    } else if (sumS >= 0.8 && sumL >= 0.8 && sumM < Math.max(0.05, 0.25 - dryPenaltyReduction * 0.2)) {
      isDryStagnant = true;
      volatility += 1;
      const dryName = disciplineId === 'forging'
        ? '脆硬拒锻'
        : (disciplineId === 'cooking' ? '干柴涩口' : (disciplineId === 'tailoring' ? '僵涩起毛' : '干涸滞涩'));
      const dryDetail = disciplineId === 'forging'
        ? '烈火与硬矿缺乏韧脉牵引，铁胚脆硬难延'
        : (disciplineId === 'cooking'
          ? '烈味与重底缺乏鲜汤润泽，锅底干柴涩口'
          : (disciplineId === 'tailoring'
            ? '灼丝与硬衬缺乏柔丝牵引，布面僵涩滞针'
            : '烈硫与死盐缺乏灵汞牵引，炉底干涩难融'));
      operators.push({
        id: 'dry-stagnant',
        name: dryName,
        delta: 2,
        category: 'operator',
        detail: dryDetail
      });
    }

    // 5) 6 Extreme Single-Slot Polarization Routes (Section 3.2: ratio >= 62% & totalTri >= 1.8)
    if (totalTri >= 1.8) {
      let rawPolar = null;
      if (sulfurRatio >= 0.62) {
        rawPolar = avgFlux <= 0.5
          ? POLARIZATION_ROUTES.pure_saint_sulfur
          : POLARIZATION_ROUTES.raging_cataclysm_sulfur;
      } else if (mercuryRatio >= 0.62) {
        rawPolar = avgFlux > 0
          ? POLARIZATION_ROUTES.flux_phantom_mercury
          : POLARIZATION_ROUTES.law_equilibrium_mercury;
      } else if (saltRatio >= 0.62) {
        rawPolar = avgTemp <= -1.0
          ? POLARIZATION_ROUTES.abyssal_dead_salt
          : POLARIZATION_ROUTES.vital_living_salt;
      }
      if (rawPolar) {
        const discFlavor = (rawPolar.flavorByDiscipline && rawPolar.flavorByDiscipline[disciplineId]) || rawPolar.flavor;
        polarization = { ...rawPolar, flavor: discFlavor, masteryShift: TIER_SCALING_TABLE[effectiveQualityInfo.tier - 1].masteryShift };
        operators.push({
          id: 'polar-' + polarization.id,
          name: '偏科·' + polarization.name,
          delta: polarization.dcDelta,
          category: 'polarization',
          detail: '单原素极化突破 62% 警戒线：' + polarization.flavor + '（' + tensionWord + ' +' + polarization.volDelta + '）'
        });
        volatility += polarization.volDelta;
      }
    }

    // 6) Star Resonance (strictly requires >= 2 DISTINCT baseProfileIds!) vs Overload vs Clutter
    const sharedDistinctStars = [];
    starBaseIdMap.forEach((baseSet, starName) => {
      if (baseSet.size >= 2) {
        sharedDistinctStars.push(starName);
      }
    });

    const allMarsOnly = distinctOccultBaseIds.size >= 3 && luminarySet.size === 1 && luminarySet.has('mars');
    const allSaturnOnly = distinctOccultBaseIds.size >= 3 && luminarySet.size === 1 && luminarySet.has('saturn');
    if (allMarsOnly || allSaturnOnly) {
      hasOverload = true;
      volatility += 2;
      operators.push({
        id: 'luminary-overload',
        name: '偏亢过载',
        delta: 3,
        category: 'operator',
        detail: distinctOccultBaseIds.size + ' 种投入物全堆' + (allMarsOnly ? '火曜' : '土曜') + '且无异曜牵制，' + tensionWord + '骤升'
      });
    } else if (sharedDistinctStars.length > 0) {
      operators.push({
        id: 'star-resonance',
        name: '同星叠奏',
        delta: -1,
        category: 'operator',
        detail: '不同基底投入物共享【' + sharedDistinctStars[0] + '】星位，权能纯度凝聚'
      });
    }

    // Anti-kitchen-sink clutter penalty (Section 6.3 Rule C)
    const cHasMercuryPrimary = slotAgg.medium.stars.some((st) => st.luminary === 'mercury');
    if (distinctOccultBaseIds.size >= 5 && luminarySet.size >= 5 && !cHasMercuryPrimary) {
      const clutterName = disciplineId === 'forging'
        ? '矿性驳杂'
        : (disciplineId === 'cooking' ? '串味驳杂' : (disciplineId === 'tailoring' ? '纹路芜杂' : '药性芜杂'));
      operators.push({
        id: 'occult-clutter',
        name: clutterName,
        delta: 2,
        category: 'operator',
        detail: '投入 5 种以上横跨 5 曜的杂糅原料且 C 槽无水曜统合，气机驳杂'
      });
      volatility += 1;
      craftLossDelta += 15;
    }

    // 7) Slot D Catalyst Operators (渊瞳/紫魄 Mirror Inversion & 余烬封锚)
    if (catalystList.length > 0) {
      const catHasAbyssMirror = slotAgg.catalyst.stars.some((st) => {
        const info = getStarInfo(st.starName);
        return Boolean(info && info.abyssMirror);
      });
      const catText = catalystList.map((c) =>
        (c.profile.essenceHead || '') + ' ' + (c.profile.aspectKeywords || []).join(' ') + ' ' + (c.profile.occultRaw || '')
      ).join(' ');
      const catHasInvertWord = INVERSION_KEYWORD_RE.test(catText);

      if (catHasAbyssMirror || (catHasInvertWord && !isSwappedAB)) {
        isInverted = true;
        volatility += 1;
        operators.push({
          id: 'mirror-inversion',
          name: '渊瞳镜翻',
          delta: 2,
          category: 'operator',
          detail: '引星催化引发极性暗面镜像翻转，权能向逆向词库折射'
        });
      }

      const catHasEmberSeal = slotAgg.catalyst.stars.some((st) => {
        const info = getStarInfo(st.starName);
        return Boolean(info && info.emberSeal);
      });
      if (catHasEmberSeal) {
        operators.push({
          id: 'catalyst-ember-seal',
          name: '余烬封锚',
          delta: 1,
          category: 'operator',
          detail: '槽位 D 锁死挥发损耗（后台品相损耗大幅降低）'
        });
        craftLossDelta -= 15;
        starTraitsTriggered.push('余烬封锚');
      }
    }

    // 8) 26-Star Individual Passive Traits (distinct star fingerprints in action)
    if (starAInfo && starAInfo.primaryAnchorCalm) {
      volatility = Math.max(0, volatility - 1);
      starTraitsTriggered.push('苍帝稳底');
    }
    if (starInfoSet.has('守望星') && luminarySet.has('mars')) {
      volatility = Math.max(0, volatility - 1);
      starTraitsTriggered.push('守望镇火');
    }
    if (starInfoSet.has('前刻星')) {
      volatility += 1;
      starTraitsTriggered.push('前刻先兆');
    }
    if (starInfoSet.has('银侍星') && (slotAgg.medium.stars.some((s) => s.starName === '银侍星') || slotAgg.catalyst.stars.some((s) => s.starName === '银侍星'))) {
      starTraitsTriggered.push('银侍折射');
    }
    if (starInfoSet.has('月坠') && disciplineId === 'alchemy' && alchemySolvent === 'water') {
      craftLossDelta -= 10;
      starTraitsTriggered.push('月坠清露');
    }
    if (starInfoSet.has('老银色星环') && disciplineId === 'forging') {
      craftLossDelta -= 10;
      starTraitsTriggered.push('星环定脉');
    }
    if (starInfoSet.has('后刻星')) {
      craftLossDelta -= 12;
      starTraitsTriggered.push('后刻锁效');
    }
    if (starInfoSet.has('长明星')) {
      craftLossDelta -= 6;
      starTraitsTriggered.push('长明余温');
    }

    // 9) Discipline Law (Section 3.1: NO free +1 handouts; enforce violations only!)
    if (disciplineId === 'cooking') {
      const hasTabooStar = entries.some((e) =>
        (e.item.profile.stars || []).some((st) => {
          const info = getStarInfo(st.starName);
          return Boolean(info && info.tabooInCooking);
        })
      );
      if (hasTabooStar) {
        isCookingTaboo = true;
        volatility += 2;
        operators.push({
          id: 'discipline-cooking-taboo',
          name: '禁忌入膳',
          delta: 4,
          category: 'discipline',
          detail: '误投渊瞳星/紫魄星腐毒死寂之材入菜，锅气剧烈反噬'
        });
      } else if ((luminarySet.has('venus') || luminarySet.has('jupiter')) && Math.abs(avgTemp) <= 1.6) {
        operators.push({
          id: 'discipline-cooking',
          name: '烹饪膳食契合',
          delta: -1,
          category: 'discipline',
          detail: '丰饶金木与温润火候相合，汤气醇厚入味'
        });
      }
    } else if (disciplineId === 'forging') {
      if (sumS < 0.2 && sumL < 0.2 && sumM >= 0.8) {
        operators.push({
          id: 'discipline-forging-no-body',
          name: '锻炉无骨',
          delta: 2,
          category: 'discipline',
          detail: '锻造全为流汞之水而缺硫火与盐骨，难以锤炼成形'
        });
      } else if ((luminarySet.has('mars') || luminarySet.has('sun')) && luminarySet.has('saturn')) {
        operators.push({
          id: 'discipline-forging',
          name: '锻造刚火淬骨',
          delta: -1,
          category: 'discipline',
          detail: '烈火锻胚配以寒盐淬骨，契合锻造铁砧之道'
        });
      }
    } else if (disciplineId === 'alchemy') {
      if (sumM < 0.15 && totalTri >= 1.5 && !isDryStagnant) {
        operators.push({
          id: 'discipline-alchemy-dry',
          name: '缺媒难溶',
          delta: 1,
          category: 'discipline',
          detail: '炼金全炉几无灵汞媒介，药液难以融合'
        });
      } else if (mercuryRatio >= 0.25 && mercuryRatio <= 0.45 && !isThermalClash) {
        operators.push({
          id: 'discipline-alchemy',
          name: '炼金汞媒契合',
          delta: -1,
          category: 'discipline',
          detail: '黄金灵汞充盈稳定，最宜坩埚精馏与溶剂萃取'
        });
      }
    } else if (disciplineId === 'tailoring') {
      if (avgTemp >= 2.2 && !luminarySet.has('saturn') && !luminarySet.has('mercury')) {
        operators.push({
          id: 'discipline-tailoring-scorch',
          name: '炽焰焦线',
          delta: 2,
          category: 'discipline',
          detail: '织造炉温过烈且无冷盐/水媒护丝，极易焦断经纬'
        });
        volatility += 1;
      } else if (luminarySet.has('moon') || luminarySet.has('venus') || luminarySet.has('jupiter')) {
        operators.push({
          id: 'discipline-tailoring',
          name: '裁缝经纬契合',
          delta: -1,
          category: 'discipline',
          detail: '月华柔丝与草木韧缕交织，契合织机纺线之道'
        });
      }
    }

    // 10) Mastered Primary Material Craftsmanship (-1 DC when primary reaches Lv.2 通晓)
    if (primary && actorGrimoire) {
      const effectiveArtisanTier = (craftCredentials && craftCredentials.byDiscipline && craftCredentials.byDiscipline[disciplineId])
        ? craftCredentials.byDiscipline[disciplineId].tier
        : (actorStats && Number.isFinite(actorStats.lifeTier) ? actorStats.lifeTier : 1);
      const primProf = computeMaterialProficiency(primary, primary.quality, actorGrimoire, effectiveArtisanTier);
      if (primProf.level >= 2) {
        const masteredName = disciplineId === 'forging'
          ? '熟砧知铁'
          : (disciplineId === 'cooking' ? '熟灶知味' : (disciplineId === 'tailoring' ? '熟手顺针' : '熟手控火'));
        const masteredAction = disciplineId === 'forging'
          ? '落锤淬火拿捏自如'
          : (disciplineId === 'cooking' ? '火候调味拿捏自如' : (disciplineId === 'tailoring' ? '走针绷力拿捏自如' : '火候拿捏自如'));
        operators.push({
          id: 'proficiency-mastered-primary',
          name: masteredName,
          delta: -1,
          category: 'proficiency',
          detail: '主材「' + (primary.profile.name || primary.displayName) + '」已达通晓（Lv.2），' + masteredAction
        });
      }
    }
  }

  // Preprocess & high-pressure loss factors
  if (hasPreprocessed) craftLossDelta -= 8;
  const hasLockStar = Array.from(starInfoSet.values()).some((st) => st && st.lockEffect);
  if (hasLockStar) craftLossDelta -= 8;

  // Clamp volatility to [0, 6]
  volatility = hasOccultInput ? aocClamp(Math.round(volatility), 0, 6) : 0;
  if (isDryStagnant || volatility >= 4) craftLossDelta += 14;
  const volatilityProfile = resolveVolatilityProfile(volatility, disciplineId);

  if (modifiersOnly) return [...operators, ...skyModifiers];

  const baseDc = effectiveQualityInfo.baseDc;
  const targetTier = effectiveQualityInfo.tier;
  const rawModifiers = [...operators, ...skyModifiers];
  const auxiliaries = { medium: [], catalyst: [] };
  for (const { slotKey, item } of entries) {
    if (isAuxiliarySlot(slotKey) && item.profile.domain !== 'plain') {
      auxiliaries[slotKey].push({ item, eta: auxiliaryOutputFactor(targetTier, getQualityInfo(item.quality).tier) });
    }
  }
  const allModifiers = weightAuxiliaryOperators(rawModifiers, auxiliaries, (c, d) => evaluateReactionPass({
    ...input,
    slots: { ...slots, medium: c.map((part) => part.item), catalyst: d.map((part) => part.item) }
  }, true));
  const scoreModifiers = (list) => aocRound2(list.reduce((acc, op) => acc + op.delta, 0));
  const rawScore = scoreModifiers(allModifiers);
  const severe = isDryStagnant || isCookingTaboo || hasOverload || isThermalClash;
  const dcLedger = settleMaterialResistance({
    entries, quality: effectiveQualityInfo, hasOccultInput, hasBothCoreSlots, rawScore,
    rawOperatorScore: scoreModifiers(rawModifiers), severe, volatility, polarization
  });
  const { dcMod, rawDcMod, minDcMod } = dcLedger;

  const highTier = targetTier >= 4 && hasBothCoreSlots;
  const coreLead = (slotAgg.primary.stars || []).find((star) => star.tier === 'primary') || slotAgg.primary.stars[0];
  const leadStar = coreLead && coreLead.tier === 'primary' ? getStarInfo(coreLead.starName) : null;
  const refinementTier = craftTier === 'semi' && hasBothCoreSlots ? entries.reduce((tier, { slotKey, item }) => {
    if (slotKey !== 'primary' && slotKey !== 'secondary') return tier;
    const itemTier = getQualityInfo(item.quality).tier;
    return item.profile.domain !== 'plain' && (item.profile.stars || []).some((star) => star.tier === 'primary')
      ? Math.max(tier, Math.min(targetTier, itemTier)) : tier;
  }, 0) : 0;
  const masteryShifts = {
    polarization: polarization ? polarization.masteryShift : 0,
    refinement: refinementTier >= 4 ? -(refinementTier - 2) : 0,
    critical: !polarization && volatility >= 4 ? -2 : 0
  };
  const conservationStars = Array.from(starInfoSet.values())
    .filter((star) => star.lockEffect || star.emberSeal || CONSERVATION_STARS.has(star.starName))
    .map((star) => star.starName);
  const protection = highTier && volatility === 0 && !severe && conservationStars.length > 0 ? {
    stars: conservationStars,
    normalFailureLossRate: 0.25,
    naturalOne: craftTier === 'final' && targetTier >= 5 && hasGoldenBridge && rawScore <= 0 &&
      ['medium', 'catalyst'].every((slot) => auxiliaries[slot].length > 0 &&
        auxiliaries[slot].every(({ eta }) => eta === 1)) ? { rerolls: 1, trigger: 1 } : null
  } : null;
  let inscriptionAnchor = null;
  const isSkyModifier = (op) => op.category === 'sky' || op.category === 'tide';
  const appliedSkyModifiers = allModifiers.filter(isSkyModifier);
  const anchorEligible = highTier && !severe && dcLedger.dcBreakdown.nonPolarScore <= 0 &&
    leadStar && scoreModifiers(appliedSkyModifiers) < 0;
  if (anchorEligible) {
    // Re-evaluate the lead in isolation so a blessing earned solely by an unrelated C/D star
    // cannot mint a law for A. Compare against the same non-stellar weather conditions.
    const skyForLead = (includeLead) => evaluateSkyMatrix({
      skyContext, openSkyWindow, entries: entries.filter((e) => e.slotKey === 'primary'), disciplineId,
      alchemySolvent, avgTemp: getProfileField(primary.profile).temp,
      luminarySet: new Set(includeLead ? [leadStar.luminary] : []),
      starNameSet: new Set(includeLead ? [leadStar.starName] : []),
      primarySecondaryStars: new Set(includeLead ? [leadStar.starName] : []), catalystStars: new Set()
    });
    const ownSky = skyForLead(true);
    const genericSky = skyForLead(false);
    const actualSkyIds = new Set(appliedSkyModifiers.filter((op) => op.delta < 0).map((op) => op.id));
    const genericIds = new Set(genericSky.mods.map((op) => op.id));
    const matchingSky = ownSky.mods.find((op) => op.delta < 0 && actualSkyIds.has(op.id) && !genericIds.has(op.id));
    if (matchingSky) {
      inscriptionAnchor = { starName: leadStar.starName, theme: leadStar.traitLabel, skyLabel: matchingSky.name };
    }
  }

  // Silent Loss Profile (zero DC contamination!)
  const discCredentialTier = (craftCredentials && craftCredentials.byDiscipline && craftCredentials.byDiscipline[disciplineId])
    ? craftCredentials.byDiscipline[disciplineId].tier
    : null;
  const effectiveActorTier = discCredentialTier != null && discCredentialTier > 0
    ? discCredentialTier
    : (actorStats && Number.isFinite(actorStats.lifeTier) ? actorStats.lifeTier : effectiveQualityInfo.tier);

  const silentLoss = computeSilentLossProfile({
    disciplineId,
    targetQualityTier: effectiveQualityInfo.tier,
    effectiveActorTier,
    entries,
    actorGrimoire,
    skyLossDelta: skyEval.skyLossDelta,
    craftLossDelta
  });

  const proficiencyNarrative = entries.length > 0
    ? buildProficiencyNarrative(entries, actorGrimoire, effectiveActorTier, disciplineId)
    : '';

  // Dominant luminaries sorted by weighted appearance
  const lumCounts = {};
  for (let i = 0; i < entries.length; i++) {
    const stars = entries[i].item.profile.stars || [];
    const slotW = SLOT_WEIGHTS[entries[i].slotKey] || 0.75;
    for (let j = 0; j < stars.length; j++) {
      const lid = stars[j].luminary;
      lumCounts[lid] = (lumCounts[lid] || 0) + (stars[j].tier === 'primary' ? 1.0 : 0.7) * slotW;
    }
  }
  const dominantLuminaries = Object.keys(lumCounts)
    .sort((a, b) => lumCounts[b] - lumCounts[a])
    .map((id) => ({ id, name: LUMINARIES[id] ? LUMINARIES[id].name : id, weight: aocRound2(lumCounts[id]) }));

  const activeStarNames = Array.from(starInfoSet.keys());

  return {
    ready: count > 0,
    canProduce: hasBothCoreSlots,
    discipline,
    craftTier,
    quantity: effectiveQuantity,
    requestedQuantity: quantity,
    hasBlueprint,
    hasVerifiedSelfRecipe,
    entries,
    requestedQuality,
    effectiveQuality,
    baseDc,
    ...dcLedger,
    // Read-only transitional compatibility aliases (opposite sign: + = easier)
    legacyCheckBonus: -dcMod || 0,
    checkBonus: dcMod === 0 ? 0 : -dcMod,
    rawCheckBonus: rawDcMod === 0 ? 0 : -rawDcMod,
    maxPositiveBonus: Math.max(0, -minDcMod),
    sameQualityMet,
    downgradeWarning,
    controlledLicenseWarning,
    blueprintWarning,
    hasPreprocessed,
    hasOccultInput,
    mutationKind,
    mutationMeta: resolvePhaseMetaForDiscipline(mutationKind, disciplineId),
    directedSubstate,
    gradients: {
      deltaTemp,
      deltaFlux,
      spanT,
      spanF
    },
    volatility,
    volatilityProfile,
    polarization,
    masteryShifts,
    protection,
    inscriptionAnchor,
    silentLoss,
    proficiencyNarrative,
    starTraitsTriggered,
    activeStarNames,
    skyMatrixLabel: skyEval.matrixLabel,
    skySheltered: Boolean(skyEval.sheltered),
    triPrima: {
      sulfur: aocRound2(sumS),
      mercury: aocRound2(sumM),
      salt: aocRound2(sumL),
      total: totalTri,
      ratios: {
        sulfur: sulfurRatio,
        mercury: mercuryRatio,
        salt: saltRatio
      },
      inGoldenMercuryBand: Boolean(sumS > 0 && sumL > 0 && mercuryRatio >= 0.25 && mercuryRatio <= 0.45)
    },
    field: {
      avgTemp,
      avgFlux,
      tempSpan: spanT,
      fluxSpan: spanF
    },
    polarity: {
      avgHeat: avgTemp,
      avgOrder: aocRound2(-avgFlux),
      heatSpan: spanT
    },
    dominantLuminaries,
    operators: allModifiers.filter((op) => !isSkyModifier(op)),
    skyModifiers: appliedSkyModifiers,
    allModifiers,
    flags: {
      isInverted,
      isSwappedAB,
      isDryStagnant,
      isThermalClash,
      isThermalSublimated,
      isCookingTaboo,
      hasOverload,
      hasPolarization: Boolean(polarization)
    },
    diceAdvice: computeDicePoolAdvice(actorStats, effectiveQualityInfo.tier)
  };
}

module.exports = {
  PHASE_MUTATION_META,
  LUMINARY_PAIR_PHASE_MAP,
  POLARIZATION_ROUTES,
  TIER_SCALING_TABLE,
  SILENT_LOSS_TIERS,
  VOLATILITY_PROFILES_BY_DISCIPLINE,
  resolvePhaseMetaForDiscipline,
  lookupLuminaryPairPhase,
  computeDicePoolAdvice,
  resolveVolatilityProfile,
  computeSilentLossProfile,
  evaluateCraftingReaction
};
