'use strict';

const { aocClamp } = require('../versioning.js');
const { getDisciplineShell, resolveCraftTechnique } = require('./occultLexicon.js');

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

const THERMAL_STATE_BY_DISCIPLINE = {
  alchemy: {
    plain: '常火平缓',
    calm: '温润可控',
    critical: '狂躁欲裂',
    tense: '紧绷躁动',
    hot: '炽盛奔涌',
    warm: '温煦升腾',
    cold: '寒冽凝霜',
    cool: '清冷沉静'
  },
  forging: {
    plain: '平炭稳锻',
    calm: '锻温沉稳',
    critical: '烈焰惊裂',
    tense: '红热紧绷',
    hot: '白炽奔火',
    warm: '赤红渐旺',
    cold: '寒铁凝霜',
    cool: '冷钢内敛'
  },
  cooking: {
    plain: '文火平炊',
    calm: '火候匀称',
    critical: '猛沸欲焦',
    tense: '急火逼锅',
    hot: '旺火浓香',
    warm: '微沸生温',
    cold: '清寒凝露',
    cool: '沁凉澄澈'
  },
  tailoring: {
    plain: '平梭顺纹',
    calm: '经纬温顺',
    critical: '绷线欲断',
    tense: '张力紧绷',
    hot: '流火灼丝',
    warm: '暖辉润缕',
    cold: '寒霜凝丝',
    cool: '素银垂静'
  }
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
  const tech = resolveCraftTechnique(
    discId,
    options && (options.craftTechnique || options.craftTechniques),
    options && options.alchemySolvent
  );

  if (flags.isCookingTaboo) {
    return '锅中汤汁泛起诡异的墨紫冷泡，蒸气带着刺鼻苦涩与寒意，宛如禁忌阴影在汤面翻卷';
  }

  // Discipline-specific special states (alchemy keeps legacy strings verbatim for unit test anchors)
  if (discId === 'forging') {
    if (flags.isThermalClash) {
      return '砧火间赤焰与寒铁剧烈相激，火星四溅并传出尖锐金属脆响，胚骨躁烈难驯';
    }
    if (flags.isThermalSublimated) {
      return '淬火介质顺着铁纹托住冰火两极，砧面上浮起半青半赤的双色叠锻流纹，刚柔并济';
    }
    if (reaction.polarization) {
      return '砧火间单极矿韵炽盛欲裂，' + reaction.polarization.name + '的锐烈锋痕几乎压过其余铁色，砧身嗡鸣紧绷';
    }
    if (flags.hasOverload) {
      return '过载的同源星力在胚骨深处呼啸堆积，铁砧发颤低鸣，赤芒刺目欲迸';
    }
    if (flags.isInverted) {
      return '胚体表面覆上一层暗银蚀膜，原本外放的火色悄然倒卷沉入刃芯，映出与常理相反的冷冽锋影';
    }
    if (flags.isDryStagnant) {
      return '铁胚表面干裂起皮，烈火与死矿彼此排斥拒锻，似缺一缕韧脉牵引成纹';
    }
    if (reaction.directedSubstate && reaction.directedSubstate.id === 'cold-core-fire') {
      return '冷硬钢壳稳稳锁住胚芯奔涌的赤芒，寒刃之下隐闻蓄势待发的闷雷回响';
    }
    if (reaction.directedSubstate && reaction.directedSubstate.id === 'quench-shatter') {
      return '赤红铁胚骤遇寒髓激冷，白汽轰然腾起，刃面凝出锋锐而危险的冰裂细纹';
    }
    if (tech.id === 'quench_oil') {
      if (temp >= 1.4) return '油浴回火腾起厚重金赤烟弧，刃身泛起柔韧绵密的云纹，敲击间回声沉实雄厚';
      if (temp <= -1.0) return '冷油慢淬将寒意稳稳压入钢骨，暗光内敛如墨玉，厚重而不失弹性';
      return '冷油慢淬令铁髓与星辉在锤息间柔韧咬合，器骨渐渐显出厚实绵密的锻纹';
    }
    if (temp >= 1.4) return '炉火吐出致密的金赤长舌，清泉急淬间金属胚体泛起匀称刃纹，敲击回声清越刚锐';
    if (temp <= -1.0) return '寒水急淬在胚体表面凝出细密霜纹，冷光内敛，刃脊似有月色流走';
    return '砧台火色温润沉稳，清泉急淬令铁髓与星辉在锤息间利落咬合，现出冷峻凝练的锋纹';
  }

  if (discId === 'cooking') {
    if (flags.isThermalClash) {
      return '锅中滚油与寒汁剧烈翻涌相撞，锅盖轻跳作响，辛烈热气与冷香彼此冲撞难驯';
    }
    if (flags.isThermalSublimated) {
      return '高汤鲜韵化作桥梁托住冰火两味，锅中荡起清澈而滚烫的双重奇香，鲜冽交融而生威';
    }
    if (reaction.polarization) {
      return '锅中单极味韵浓郁欲溢，' + reaction.polarization.name + '的霸道香气几乎吞没其余配味，锅气紧绷逼人';
    }
    if (flags.hasOverload) {
      return '过载的同源星味在锅底猛烈翻腾堆积，滚泡四溅、异香冲顶欲溢';
    }
    if (flags.isInverted) {
      return '汤面浮起一层暗银微油，原本张扬的香气悄然向内倒收，透出与常理相反的幽微回味';
    }
    if (flags.isDryStagnant) {
      return '锅底干涩发紧，辛烈与咸重彼此僵持不融，似缺一勺鲜汤润泽化味';
    }
    if (reaction.directedSubstate && reaction.directedSubstate.id === 'cold-core-fire') {
      return '清冷外汤稳稳裹住内里炙热的食材芯韵，入口之前已觉冷热蓄势暗藏';
    }
    if (reaction.directedSubstate && reaction.directedSubstate.id === 'quench-shatter') {
      return '炙烫食材骤遇寒露冰激，白气轰然蒸腾，表层凝出脆薄而险峻的冰霜脆壳';
    }
    if (tech.id === 'sear') {
      if (temp >= 1.2) return '烈灶猛火逼出脆亮焦香，金赤油星伴随草木辛韵腾空而起，锅气炽烈诱人';
      if (temp <= -0.8) return '猛火快炙锁住冰鲜本味，外焦微暖而内里清凉剔透，令周遭空气清爽一振';
      return '猛火急烹瞬间锁住丰沛汁水，焦香与鲜灵余韵交织回环，锅气饱满振奋';
    }
    if (temp >= 1.2) return '汤锅笃煲起细密金泡，暖香与草木辛韵随热气扶摇直上，令周遭空气微醺暖融';
    if (temp <= -0.8) return '文火慢煨出薄如晨露的冷香清汤，色泽澄明剔透，令人心神一静';
    return '文火慢煨间沸泡匀称柔和，草木与鲜醇余香徐徐融为一汤，化作温润不散的氤氲锅气';
  }

  if (discId === 'tailoring') {
    if (flags.isThermalClash) {
      return '绷面上灼丝与寒缕剧烈排斥绷紧，线脚传出细密铮响与星芒火星，经纬躁烈难驯';
    }
    if (flags.isThermalSublimated) {
      return '柔润秘丝化作桥梁顺合冰火两极，绷面浮起半霜半炽的双色流光暗纹，静谧而生威';
    }
    if (reaction.polarization) {
      return '绷面上单极星纹炽盛欲裂，' + reaction.polarization.name + '的锐烈光痕几乎吞没其余底色，绣架微颤紧绷';
    }
    if (flags.hasOverload) {
      return '过载的同源星芒沿着经纬线呼啸堆叠，绣绷铮鸣发紧，术式微光刺目欲溢';
    }
    if (flags.isInverted) {
      return '布面浮起一层暗银织光，原本外显的华彩悄然向里衬倒卷，映出与常理相反的匿影暗纹';
    }
    if (flags.isDryStagnant) {
      return '面料僵硬起毛，灼线与硬衬彼此排斥滞针，似缺一股滑顺秘丝居中牵引';
    }
    if (reaction.directedSubstate && reaction.directedSubstate.id === 'cold-core-fire') {
      return '冰霜外料稳稳锁住内衬潜藏的炽热星纹，静谧衣褶之下隐有奔涌暗流';
    }
    if (reaction.directedSubstate && reaction.directedSubstate.id === 'quench-shatter') {
      return '炙纹主匹骤遇寒丝锁边，冷雾轻散间布面凝出锋锐而易裂的霜晶折痕';
    }
    if (tech.id === 'gossamer') {
      if (temp >= 1.2) return '单丝悬梭间轻纱泛起流火微晕，纹路疏朗通透却暗藏暖芒，随风轻扬如霞';
      if (temp <= -0.8) return '疏朗轻织让寒丝呈现出银霜般空灵垂坠的质感，经纬微隙仿佛吸尽周遭杂音';
      return '疏朗轻织令经纬线在梭影中轻盈浮贴，料面流转着空灵微光，轻若无物';
    }
    if (temp >= 1.2) return '双股密针穿梭间丝缕泛起微暖辉泽，暗绣紧实而藏锋，布面似有流火轻拂';
    if (temp <= -0.8) return '细密暗绣在冷光下显出银霜般绵密柔滑的垂坠感，经纬交错处几乎吸尽周遭杂音';
    return '双股暗绣在梭影中细密贴合，料面流转着内敛而匀称的锁咒微光，触感坚韧服帖';
  }

  // Alchemy (100% preserves existing test anchors)
  if (flags.isThermalClash) {
    return '釜中冷焰与霜雾剧烈冲撞，壁面发出细密的脆响与爆裂火星，气机躁烈难驯';
  }
  if (flags.isThermalSublimated) {
    return '柔润灵媒化作桥梁托住冰火两极，釜中浮起半澄半炽的双色光环，静极而生威';
  }
  if (reaction.polarization) {
    return '釜中单极星韵炽盛欲溢，' + reaction.polarization.name + '的锐烈光痕几乎吞没其余杂色，器壁嗡鸣紧绷';
  }
  if (flags.hasOverload) {
    return '过载的同源星力在器皿深处呼啸堆叠，炉壁嗡鸣震颤，光晕刺目欲溢';
  }
  if (flags.isInverted) {
    return '釜中浮起一层暗银镜膜，原本升腾的光色悄然倒卷沉入器底，映出与常理相反的幽微倒影';
  }
  if (flags.isDryStagnant) {
    return '器底干涩焦鸣，结晶与灰屑彼此排斥凝滞，似缺一缕灵液牵引成流';
  }
  if (reaction.directedSubstate && reaction.directedSubstate.id === 'cold-core-fire') {
    return '釜中外层冷髓稳稳锁住内里奔涌的炽芒，寒壳之下隐闻闷雷蓄势';
  }
  if (reaction.directedSubstate && reaction.directedSubstate.id === 'quench-shatter') {
    return '釜中炽红底材骤遇极寒侵袭，白雾轰然蒸腾，器表凝出锋锐而危险的冰裂细纹';
  }

  if (tech.id === 'oil') {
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

function buildBalanceHint(discId, reaction, allPlain) {
  if (allPlain) {
    if (discId === 'forging') return '凡尘矿铁质朴沉实，无星曜偏性干涉，全凭抡锤锻艺本功成器。';
    if (discId === 'cooking') return '凡尘食材本味朴实，无星曜偏性干涉，全凭灶火厨艺本功成肴。';
    if (discId === 'tailoring') return '凡尘布丝质朴服帖，无星曜偏性干涉，全凭剪裁针艺本功成衣。';
    return '凡尘胚料质朴稳重，无星曜偏性干涉，全凭匠艺本功成器。';
  }
  const flags = reaction.flags || {};
  if (reaction.triPrima && reaction.triPrima.inGoldenMercuryBand) {
    if (discId === 'forging') return '铁纹与韧脉匀称咬合，炉火、韧脉与钢骨浑圆顺服，毫无脆滞之感。';
    if (discId === 'cooking') return '五味在鲜汤中圆融化开，镬气、鲜泽与醇底浑圆顺服，毫无杂涩之感。';
    if (discId === 'tailoring') return '经纬张力匀称舒展，流光、柔丝与骨撑浑圆顺服，毫无滞针之感。';
    return '液面旋涡匀称，硫汞盐气机浑圆顺服，毫无滞涩之感。';
  }
  if (reaction.polarization) {
    const pName = reaction.polarization.name;
    if (discId === 'forging') return '单极矿韵越线高悬，铁胚深处涌动着危险而纯粹的「' + pName + '」锋性。';
    if (discId === 'cooking') return '单极味韵越线高悬，锅中翻涌着危险而纯粹的「' + pName + '」奇味。';
    if (discId === 'tailoring') return '单极星纹越线高悬，织面绷紧着危险而纯粹的「' + pName + '」灵势。';
    return '单极原素越线高悬，器内涌动着危险而纯粹的「' + pName + '」极性。';
  }
  if (flags.isDryStagnant) {
    if (discId === 'forging') return '胚体干脆发硬，烈火与硬矿相抗，似缺淬火韧脉居中牵引。';
    if (discId === 'cooking') return '锅底干柴发涩，烈味与重底相抗，似缺鲜润高汤居中润合。';
    if (discId === 'tailoring') return '面料僵涩起毛，灼丝与硬衬相抗，似缺滑顺秘丝居中牵引。';
    return '器底干涩焦鸣，烈性与凝滞相抗，似缺灵液牵引。';
  }
  if (flags.isThermalClash) {
    if (discId === 'forging') return '寒铁与赤焰在砧间剧烈冲撞，亟需淬火媒居中调停。';
    if (discId === 'cooking') return '寒鲜与烈火在锅中剧烈冲撞，亟需温润高汤居中调停。';
    if (discId === 'tailoring') return '霜丝与灼缕在绷面剧烈排斥，亟需秘法柔丝居中调停。';
    return '两股寒热烈性在暗中剧烈冲撞，亟需温和灵媒居中调停。';
  }
  if (flags.isThermalSublimated) {
    if (discId === 'forging') return '原本相克的冰火矿性经淬火媒牵引化克为生，器骨隐隐升华。';
    if (discId === 'cooking') return '原本相冲的寒热食材经高汤牵引奇妙相融，鲜韵隐隐拔升。';
    if (discId === 'tailoring') return '原本排斥的寒暖丝缕经秘丝牵引浑然交织，纹光隐隐拔升。';
    return '原本相克的极性在灵媒牵引下意外相容，气机隐隐拔升。';
  }
  if (flags.hasOverload) {
    if (discId === 'forging') return '同源星力堆叠过盛，铁砧微微发颤，已有崩裂反噬之兆。';
    if (discId === 'cooking') return '同源星味堆叠过盛，锅身微微发颤，已有溢锅焦糊之兆。';
    if (discId === 'tailoring') return '同源星纹堆叠过盛，绣绷微微发颤，已有崩线裂帛之兆。';
    return '同源星力堆叠过盛，器壁微微发颤，已有溢满反噬之兆。';
  }
  if (flags.isInverted) {
    if (discId === 'forging') return '嵌晶激起幽微镜影，铁胚原本的器性正悄悄向暗面折返。';
    if (discId === 'cooking') return '秘辛激起幽微镜影，锅中原本的风味正悄悄向暗面折返。';
    if (discId === 'tailoring') return '封印绣饰激起幽微镜影，织面原本的灵纹正悄悄向暗面折返。';
    return '催化剂激起幽微镜影，釜中原本的性味正悄悄向暗面折返。';
  }
  if (discId === 'forging') return '砧间火色平稳流转，静待合锻定骨。';
  if (discId === 'cooking') return '锅中香气平稳流转，静待收汁成肴。';
  if (discId === 'tailoring') return '绷面经纬平稳贴合，静待封边成衣。';
  return '器中气机平稳流转，静待合炼定型。';
}

function buildSkyWhisper(discId, skyMods) {
  if (!Array.isArray(skyMods) || skyMods.length === 0) {
    if (discId === 'forging') return '铁坊炭火安宁，星潮未见明显起伏。';
    if (discId === 'cooking') return '灶房灯火安宁，星潮未见明显起伏。';
    if (discId === 'tailoring') return '绣坊灯火安宁，星潮未见明显起伏。';
    return '室内灯火安宁，星潮未见明显起伏。';
  }
  const netSky = skyMods.reduce((acc, m) => acc + (Number(m.delta) || 0), 0);
  if (netSky < 0) {
    if (discId === 'forging') return '窗外天时星辉垂落砧面，锤下铁髓颇为顺服。';
    if (discId === 'cooking') return '窗外天时星辉映入锅气，汤味流转颇为顺服。';
    if (discId === 'tailoring') return '窗外天时星辉拂过绣绷，梭下丝缕颇为顺服。';
    return '窗外天时星辉隐隐垂照釜面，炉中气机颇为顺服。';
  }
  if (netSky > 0) {
    if (discId === 'forging') return '外界天象气脉与炉膛相拗，落锤控温需格外留神。';
    if (discId === 'cooking') return '外界天象气脉与灶火相拗，收汁掌勺需格外留神。';
    if (discId === 'tailoring') return '外界天象气脉与经纬相拗，走针引线需格外留神。';
    return '外界天象气脉与炉火隐隐相拗，控火需格外留神。';
  }
  return '室内灯火安宁，星潮未见明显起伏。';
}

function composeBlackboxAndRiddle(reaction, options) {
  const discId = (reaction && reaction.discipline && reaction.discipline.id) || 'alchemy';
  const shell = getDisciplineShell(discId);
  const allPlain = reaction && Array.isArray(reaction.entries) && reaction.entries.length > 0 &&
    reaction.entries.every((e) => e.item.profile.domain === 'plain');

  if (!reaction || !reaction.ready) {
    const idle = shell.idleBlackbox || {};
    return {
      blackbox: {
        vesselStatusTitle: shell.vesselStatusTitle,
        vesselColorName: idle.vesselColorName || '素白静置',
        vesselHex: '#8d867a',
        thermalState: idle.thermalState || '静冷未燃',
        thermalLevel: 15,
        volatilityLabel: idle.volatilityLabel || '稳态明炉',
        lossSensory: idle.lossSensory || '器壁洁净待料。',
        sensoryVisual: idle.sensoryVisual || '器皿洁净待料，请择取主材与副材入槽。',
        balanceHint: idle.balanceHint || '工位空明，三原素尚未入席。',
        skyWhisper: idle.skyWhisper || '天幕静候开工。',
        fragments: Array.isArray(idle.fragments) ? idle.fragments.slice() : ['待料', '静候']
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
  const thermalDict = THERMAL_STATE_BY_DISCIPLINE[discId] || THERMAL_STATE_BY_DISCIPLINE.alchemy;

  const thermalLevel = Math.round(aocClamp(50 + avgTemp * 13 + vol * 6 + (flags.isThermalClash ? 12 : 0), 8, 96));
  let thermalState = thermalDict.calm;
  if (vol >= 4 || flags.isThermalClash || flags.hasOverload || flags.isCookingTaboo) {
    thermalState = thermalDict.critical;
  } else if (vol >= 2) {
    thermalState = thermalDict.tense;
  } else if (avgTemp >= 1.5) {
    thermalState = thermalDict.hot;
  } else if (avgTemp >= 0.5) {
    thermalState = thermalDict.warm;
  } else if (avgTemp <= -1.5) {
    thermalState = thermalDict.cold;
  } else if (avgTemp <= -0.5) {
    thermalState = thermalDict.cool;
  }

  const balanceHint = buildBalanceHint(discId, reaction, allPlain);
  const skyWhisper = buildSkyWhisper(discId, reaction.skyModifiers || []);

  const fallbackLossSensory = discId === 'forging'
    ? '锤音与火色中规中矩，器型平正扎实。'
    : (discId === 'cooking'
      ? '火候与咸淡中规中矩，色香平正稳妥。'
      : (discId === 'tailoring'
        ? '走梭与绷力中规中矩，剪裁平正服帖。'
        : '沸声与火色循规蹈矩，成色平正稳妥。'));
  const lossSensory = reaction.silentLoss && reaction.silentLoss.sensory
    ? sanitizeNoStatNumbers(reaction.silentLoss.sensory)
    : fallbackLossSensory;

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
  const phase2Raw = discId === 'forging'
    ? '器脉向【' + vectorCore + '】铮然咬合'
    : (discId === 'cooking'
      ? '味韵向【' + vectorCore + '】醇厚收汁'
      : (discId === 'tailoring'
        ? '织纹向【' + vectorCore + '】细密敛合'
        : '气机向【' + vectorCore + '】缓缓收束'));
  const phase2Vector = sanitizeNoStatNumbers(phase2Raw);
  const phase3Metaphor = sanitizeNoStatNumbers(describeMetaphorTail(reaction, themes));

  const fullText = sanitizeNoStatNumbers(
    '「' + phase1Visual + '；' + phase2Vector + '，' + phase3Metaphor + '」'
  );

  return {
    blackbox: {
      vesselStatusTitle: shell.vesselStatusTitle,
      vesselColorName: allPlain ? '素朴原色' : palette.name,
      vesselHex: allPlain ? '#8e887f' : palette.hex,
      thermalState: allPlain ? thermalDict.plain : thermalState,
      thermalLevel: allPlain ? 42 : thermalLevel,
      volatilityLabel: reaction.volatilityProfile ? reaction.volatilityProfile.label : (shell.idleBlackbox ? shell.idleBlackbox.volatilityLabel : '稳态明炉'),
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
  THERMAL_STATE_BY_DISCIPLINE,
  sanitizeNoStatNumbers,
  invertKeyword,
  composeBlackboxAndRiddle
};
