export type MaxLength<N extends number | Record<string, number>, ByKey extends Record<string, number> = {}> = string
export type Range<Min extends number, Max extends number> = number
export type Min<N extends number> = number
export type Over<N extends number> = number
export type Between<Min extends number, Max extends number> = number
export type Int<N extends number = number> = N
export type Pattern<P extends string, Start extends string = '', T = string> = T
export type JsonLength<T> = T
export type Size<Max extends number, T = {}> = T extends string ? {} : T
export type SectionSize<Max extends number> = {}
export type Sum<Max extends number, T = number> = T
export type Total<With extends string, Max extends number, T = string> = T
export type Count<T, Max extends number, Min extends number = 0> = T
export type CountWhere<Path extends string, Values extends string, Max extends number, Otherwise extends number> = {}
export type Above<Field extends string> = number
export type AtLeast<Field extends string, N extends number = number, Times extends number = 1> = N
export type AnyOf<Fields extends string, T> = T
export type When<Field extends string, Values extends string, Then, Else = unknown> = Then
export type Per<Field extends string, Allowed extends Record<string, string>, T, Absent extends string = never> = T
export type RefTo<Component extends string, Reserved extends string = never> = string | Reserved
export type Matching<Field extends string, T> = T
export type NonBlank<T = string> = T
export type Unique<T, Fold extends boolean = false> = T
export type Apart<Distance extends number, T> = T
export type FalseNeeds<Component extends string> = boolean
export type Within<Parent extends string, Via extends string, Required extends boolean = false> = {}
export type InBounds<Position extends string, Box extends string, Size extends string> = {}
export type Nested<T, Types extends string> = T
export type NoLongerThan<Field extends string, T, While extends string> = T
export type Bands<T, Min extends string, Max extends string, From extends number | null = null, To extends number | null = null> = T
export type KeyOf<Field extends string, Record extends string, Max extends number | undefined = undefined> = string
export type Taxonomy<Component extends string, Max extends number | undefined = undefined> = string
export type Only<Env extends 'production' | 'beta' | 'alpha', T = {}> = T
export type World = {}
export type Optional = {}
export type Definition = {}
export type WithComponents = {}
export type Requires<Components extends string, Env extends 'production' | 'beta' | 'alpha' = 'production' | 'beta' | 'alpha'> = {}

export interface Order {
  order: number
}

export interface Appearance {
  text?: string
}

export type Character = {}

export interface Description {
  text?: MaxLength<{
    Faction: 4000
    Region: 4000
    Location: 4000
    Area: 4000
    Realm: 100000
    WorldLore: 4000
    NPCType: 8000
    GameMode: 500
    Ability: 2000
    ItemDefinition: Only<'alpha', 4000>
  }>
}

export interface Image {
  url: string
}

export interface Name {
  name?: MaxLength<{ GameMode: 120; ItemDefinition: Only<'alpha', 120>; PremadeCharacter: Only<'alpha', 120> }>
}

export interface Portrait extends Requires<'Character', 'production' | 'beta'> {
  portraitHistory?: string[]
  portraitSources?: Only<'production' | 'beta', Record<string, 'uploaded' | 'generated'>>
  cutoutUrl?: string
  cutoutSourceUrl?: string
  portraitFocusX?: number
  portraitFocusY?: number
  portraitZoom?: number
  portraits?: Count<Record<string, string>, 8>
}

export interface StoryStart extends Requires<'Description' | 'Name'>, Count<{}, 101>, Size<8000, 'authoredOpening'>, WithComponents {
  storyStart: string
  locations: RefTo<'Location'>[]
  locationAreas: NoLongerThan<'locations', RefTo<'Area', ''>[], 'authoredOpening.text'>
  allowPlayerInput?: boolean
  authoredOpening?: Size<
    64000,
    {
      text: MaxLength<16000>
      sceneNPCs: RefTo<'NPC'>[]
      locationOpenings?: { location: RefTo<'Location'>; text: MaxLength<16000> }[]
      day?: Int<Min<1>>
      timeOfDay?: string
      musicTrack?: string
      soundAmbience?: string
      fallback?: 'generate' | 'error'
    }
  >
  storyVideoId?: StoryVideoId
  startingQuests?: RefTo<'Quest'>[]
  isDefault?: boolean
  startingPartyNPCs?: RefTo<'NPC'>[]
  firstQuest?: string
  questGenerationGuidance?: string
}

export interface Voice {
  voiceTag?: string
  worldVoiceId?: Only<'production' | 'beta', string> | Only<'alpha', RefTo<'WorldVoice'>>
}

export interface WorldVoice extends Requires<'Name'> {
  voiceTag?: string
  instructions?: string
  speed?: number
  effects?: {
    pitch?: { enabled: boolean; semitones: number }
    reverb?: { enabled: boolean; space: 'room' | 'hall' | 'cavern'; mix: number }
    echo?: { enabled: boolean; delayMs: number; feedback: number; mix: number }
    eq?: {
      enabled: boolean
      highPass: Filter
      lowShelf: Shelf
      bell1: Bell
      bell2: Bell
      highShelf: Shelf
      lowPass: Filter
    }
    distortion?: { enabled: boolean; drive: number }
    output?: { enabled: boolean; gainDb: number; compressor: boolean }
  }
  exposeInCharacterCreation?: boolean
  tags?: string[]
}

export interface Equipment extends Requires<'Item', 'production' | 'beta'> {
  slot?: Only<'production' | 'beta', string> | Only<'alpha', RefTo<'ItemSettings.itemSlots.slot'>>
}

export interface ItemBonuses extends Requires<'Item', 'production' | 'beta'> {
  bonuses: Bonus[]
}

export interface Item extends Requires<'Description' | 'Name'>, Only<'production' | 'beta'> {
  category: string
  quantity: number
  definitionId?: string
  tier?: string
  estimatedValue?: number
}

export interface ItemDefinition extends Requires<'Description' | 'Name', 'alpha'> {
  name: Only<'production' | 'beta', MaxLength<120>>
  category: Taxonomy<'ItemSettings.itemCategories'>
  description: Only<'production' | 'beta', MaxLength<4000>>
  bonuses: Only<'production' | 'beta', Bonus[]>
  imageFocusX?: Only<'production' | 'beta', number>
  imageFocusY?: Only<'production' | 'beta', number>
  imageUrl?: Only<'production' | 'beta', string>
  imageZoom?: Only<'production' | 'beta', number>
  slot?: Only<'production' | 'beta', Matching<'category', RefTo<'ItemSettings.itemSlots.slot'>>>
  mediaContent?: Only<'production' | 'beta', MaxLength<4000>>
  tier?: RefTo<'ItemSettings.tiers'>
  estimatedValue?: Int<Min<0>>
  needsMediaGeneration?: Only<'production' | 'beta', boolean>
}

export interface ItemImage extends Requires<'Item', 'production' | 'beta'> {
  imageFocusX?: number
  imageFocusY?: number
  imageZoom?: number
  mediaContent?: Only<'production' | 'beta', string> | Only<'alpha', MaxLength<4000>>
  needsMediaGeneration?: Only<'alpha', boolean>
}

export interface NPCCapability extends Requires<'Character'>, Only<'production' | 'beta'> {
  type?: string
  properName: string
  gender?: string
  personality?: string[]
  aliases?: string[]
  factionId?: RefTo<'Faction'>
}

export interface NPC extends Requires<'Name', 'alpha'> {
  name?: Only<'production' | 'beta', string>
  type?: Taxonomy<'NPCType'>
  currentLocation?: Only<'production' | 'beta', RefTo<'Location'>>
  currentArea?: Only<'production' | 'beta', RefTo<'Area'>>
  properName?: string
  gender?: string
  tier?: Only<'production' | 'beta', 'trivial' | 'weak' | 'average' | 'strong' | 'elite' | 'boss' | 'mythic'>
  faction?: Only<'production' | 'beta', RefTo<'Faction'>>
  factionId?: Only<'alpha', RefTo<'Faction'>>
  initialRelationship?: Only<'production' | 'beta', Range<-100, 100>>
  basicInfo?: Only<'production' | 'beta', string>
  hiddenInfo?: Only<'production' | 'beta', string>
  visualDescription?: Only<'production' | 'beta', string>
  portraitUrl?: Only<'production' | 'beta', string>
  portraits?: Only<'production' | 'beta', Count<Record<string, string>, 8>>
  portraitFocusX?: Only<'production' | 'beta', number>
  portraitFocusY?: Only<'production' | 'beta', number>
  portraitZoom?: Only<'production' | 'beta', number>
  personality?: string[]
  abilities?: Only<'production' | 'beta', string[]>
  initialKnown?: Only<'production' | 'beta', boolean>
  detailType?: Only<'production' | 'beta', 'basic' | 'detailed'>
  level?: Only<'production' | 'beta', number>
  hpMax?: Only<'production' | 'beta', number>
  hpCurrent?: Only<'production' | 'beta', number>
  healthMultiplier?: Only<'production' | 'beta', number>
  successBonus?: Only<'production' | 'beta', number>
  damageModifier?: Only<'production' | 'beta', number>
  damageReductionModifier?: Only<'production' | 'beta', number>
  worldVoiceId?: Only<'production' | 'beta', RefTo<'WorldVoice'>>
  vulnerabilities?: Only<'production' | 'beta', RefTo<'CombatSettings.damageTypes'>[]>
  resistances?: Only<'production' | 'beta', RefTo<'CombatSettings.damageTypes'>[]>
  immunities?: Only<'production' | 'beta', RefTo<'CombatSettings.damageTypes'>[]>
  portraitHistory?: Only<'production' | 'beta', string[]>
  cutoutUrl?: Only<'production' | 'beta', string>
  cutoutSourceUrl?: Only<'production' | 'beta', string>
  voiceTag?: Only<'production' | 'beta', string>
}

export interface NPCType extends Requires<'Description' | 'Name'> {
  successBonus?: number
}

export interface RelationshipDefaults {
  initialRelationship: Only<'production' | 'beta', number> | Only<'alpha', Range<-100, 100>>
}

export interface SimpleAbilities {
  abilities: string[]
}

export interface ArcCapability {
  theme: string
  surfacePremise: string
  expectedConclusion: string
  status: 'active' | 'resolved' | 'dormant'
  minQuestsForConclusion: number
  secrets?: string[]
  secretGenerationFailures?: number
}

export interface Arc extends Definition {
  theme: string
  surfacePremise: string
  expectedConclusion: string
  status: 'active' | 'resolved' | 'dormant'
  minQuestsForConclusion: number
  tags?: string[]
  secrets?: string[]
  secretGenerationFailures?: number
}

export interface NarrativeEvent extends Requires<'Name'>, Definition {
  beats: string
  storyVideoId?: StoryVideoId
  targetTurns?: number
  onCompleteEffects?: Effects
}

export interface Objective {
  text: string
  status: 'hidden' | 'active' | 'completed'
}

export interface QuestCapability extends Requires<'Name' | 'QuestProgress'> {
  completionCondition?: CompletionCondition
  onCompleteEffects?: Effects
  questStatement?: string
  mainObjective?: string
  questDesignBrief?: string
  objectives?: Record<RefTo<'Objective'>, true>
  destination?: QuestDestination
  conclusive?: boolean
}

export interface Quest extends Requires<'Name'>, Definition {
  questSource: string
  detailType: Per<'destination.kind', { tracking: 'detailed'; newLocation: 'basic' }, 'basic' | 'detailed', 'tracking'>
  status?: 'hidden' | 'planned' | 'available' | 'accepted'
  completionCondition?: CompletionCondition
  onCompleteEffects?: Effects
  questStatement?: string
  mainObjective?: string
  questDesignBrief?: string
  objectives?: Record<RefTo<'Objective'>, true>
  activeObjectiveId?: RefTo<'Objective'>
  nextStep?: { text: string; source: 'objective' | 'narrative-event' }
  destination?: QuestDestination
  conclusive?: boolean
  tags?: string[]
}

export interface Abilities {
  availableCustomAbilities: string[]
  unspentPoints: number
  abilityLearningTurnsRemaining: number
  unlockedAbilities: string[]
  newAbility?: string
}

export interface Ability extends Requires<'Description' | 'Name'>, Count<{}, 1500> {
  requirements: Count<Requirement[], 10>
  bonus: number
  cooldown: number
}

export interface Attributes {
  attributes: Record<string, number>
  unspentPoints: number
}

export interface DamageAffinities {
  vulnerabilities?: RefTo<'CombatSettings.damageTypes'>[]
  resistances?: RefTo<'CombatSettings.damageTypes'>[]
  immunities?: RefTo<'CombatSettings.damageTypes'>[]
}

export interface EncounterLevels {
  range: MinMax
}

export interface GameMode extends Requires<'Description' | 'Name'>, SectionSize<100000> {
  instructions: MaxLength<5000>
  difficulty?: string
  askTheNarratorPrompt?: MaxLength<1000>
  npcIntentInstructions?: MaxLength<5000>
}

export interface Level {
  level?: number
}

export interface Health extends Only<'alpha'> {
  hpMax?: number
  hpCurrent?: number
}

export interface NPCScaling extends Only<'alpha'> {
  tier?: 'trivial' | 'weak' | 'average' | 'strong' | 'elite' | 'boss' | 'mythic'
  healthMultiplier?: number
}

export interface CombatModifiers extends Only<'alpha'> {
  successBonus?: number
  damageModifier?: number
  damageReductionModifier?: number
}

export interface NPCCombat extends Requires<'Character' | 'Level'>, Only<'production' | 'beta'> {
  tier?: 'trivial' | 'weak' | 'average' | 'strong' | 'elite' | 'boss' | 'mythic'
  hpMax?: number
  hpCurrent?: number
  healthMultiplier?: number
  successBonus?: number
  damageModifier?: number
  damageReductionModifier?: number
  vulnerabilities?: RefTo<'CombatSettings.damageTypes'>[]
  resistances?: RefTo<'CombatSettings.damageTypes'>[]
  immunities?: RefTo<'CombatSettings.damageTypes'>[]
}

export interface PremadeCharacterCapability extends Requires<'Character'>, Only<'production' | 'beta'> {
  gender: string
  attributes?: Record<string, number>
  traits?: RefTo<'Trait'>[]
  backstory?: string
  replacesNpcId?: RefTo<'NPCCapability'>
  generatedBackground?: string
}

export interface PremadeCharacter extends Requires<'Name', 'alpha'>, Count<{}, 100> {
  name: Only<'production' | 'beta', NonBlank<MaxLength<120>>>
  gender: string
  description: Only<'production' | 'beta', string>
  attributes?: Record<string, number>
  traits?: Count<RefTo<'Trait'>[], 40>
  backstory?: string
  portraitUrl?: Only<'production' | 'beta', string>
  portraitFocusX?: Only<'production' | 'beta', number>
  portraitFocusY?: Only<'production' | 'beta', number>
  portraitZoom?: Only<'production' | 'beta', number>
  replacesNpc?: RefTo<'NPC'>
  generatedBackground?: string
  generatedAppearance?: Only<'production' | 'beta', string>
  voiceTag?: Only<'production' | 'beta', string>
  worldVoiceId?: Only<'production' | 'beta', RefTo<'WorldVoice'>>
}

export interface Resource extends Requires<'Name'> {
  initialValue: number
  maxValue: number
  rechargeRate: Int
  restRechargeMultiplier: number
  color: string
  gainPerLevel: number
  usageInstructions?: string
  isHealth?: boolean
}

export interface Resources {
  resources: Record<string, { name: string; value: number; max: number }>
}

export interface Skill extends Requires<'Description' | 'Name'>, Count<{}, 250> {
  attribute: RefTo<'AttributeSettings.attributeNames'>
  type: string
}

export interface Skills {
  trainingTurnsRemaining: number
  skillXPGains: { skill: string; amount: 'small' | 'medium' | 'large' | 'huge'; attribute: string }[]
  skills: Record<
    string,
    {
      attribute: string
      level: number
      name: string
      xp: number
      xpToNextLevel: number
      description?: string
    }
  >
  pendingSkillToLearn?: { skill: string; attribute: string; description?: string }
}

export interface Titles {
  earned: string[]
  selected?: string | null
  pendingChoice: boolean
}

export interface TraitCategory extends Requires<'Name'> {
  maxSelections: Sum<40>
  traits: RefTo<'Trait'>[]
  subcategories?: { name: string; traits: RefTo<'Trait'>[]; description?: string }[]
}

export interface Trait extends Requires<'Description' | 'Name'>, Definition, SectionSize<1750000>, WithComponents {
  traitNarrativeEffects: Total<'Description.text', 6000>
  skills: { skill: RefTo<'Skill'>; modifier: number }[]
  attributes: { attribute: RefTo<'AttributeSettings.attributeNames'>; modifier: number }[]
  resources: { resource: RefTo<'Resource'>; modifier: number }[]
  abilities: RefTo<'Ability'>[]
  requirements: Count<Requirement[], 10>
  unlockedBy: RefTo<'Trait' | 'StoryStart'>[]
  excludedBy: RefTo<'Trait' | 'StoryStart'>[]
}

export interface Traits {
  pendingPicks: number
  traits: string[]
}

export interface QuestTrigger extends Requires<'Name'>, Definition, CountWhere<'conditions.type', 'story' | 'action', 500, 4000> {
  conditions: Count<Condition[], 5>
  effects: Count<Effects, 10>
  definitionId?: string
  tags?: string[]
  script?: string
  recurring?: boolean
  scope?: 'party' | 'player'
  phase?: 'planning' | 'state'
}

export interface TriggerDefinition extends Requires<'Name'>, CountWhere<'conditions.type', 'story' | 'action', 500, 4000> {
  conditions: Count<Condition[], 5>
  effects: Count<Effects, 10>
  script?: string
  recurring?: boolean
  scope?: 'party' | 'player'
  phase?: 'planning' | 'state'
}

export interface Area extends Requires<'Place'>, Within<'Location', 'parentLocation' | 'Transform.parentId'> {
  parentLocation?: RefTo<'Location'>
  outdoor?: Only<'alpha', boolean>
  imageVariants?: Only<'alpha', Record<RefTo<'LocationSettings.imageVariants.key', 'day' | 'night'>, ImageVariantOverride>>
}

export interface DetailGeneration {
  detailType?: 'basic' | 'detailed'
  complexityType?: 'simple' | 'complex' | 'wilderness'
}

export interface Discovery {
  initialKnown?: boolean
  hidden?: boolean
}

export interface Faction extends Requires<'Description' | 'Name'> {
  factionType: 'minor' | 'major'
}

export interface Placement extends Only<'alpha'> {
  currentLocation?: RefTo<'Location'>
  currentArea?: RefTo<'Area'>
}

export interface Location
  extends Requires<'Place'>,
    Within<'Region', 'parentRegion' | 'Transform.parentId', true>,
    InBounds<'Transform.position', 'BoxCollider2D', 'LocationSettings.regionSize'> {
  entryAreaId?: RefTo<'Area'>
  parentRegion?: RefTo<'Region'>
  outdoor?: Only<'alpha', boolean>
  imageVariants?: Only<'alpha', Record<RefTo<'LocationSettings.imageVariants.key', 'day' | 'night'>, ImageVariantOverride>>
}

export interface Realm extends Requires<'Place'> {}

export interface Region extends Requires<'Place'>, Within<'Realm', 'parentRealm' | 'Transform.parentId'> {
  parentRealm?: RefTo<'Realm'>
  gridPosition?: { x: Int; y: Int }
}

export interface SceneImages {
  map?: ImageShot
  establishingShot?: ImageShot
}

export interface Secrets {
  text?: MaxLength<{ Faction: 4000; Region: 4000; Location: 4000 }>
}

export interface WorldLore extends Requires<'Description'> {}

export interface Mods extends World {
  value: { shortId: string; version?: number | null }[]
}

export interface SkillSettings extends World {
  trainingCooldown: number
  skillXPRewards: Record<string, number>
  skillBonusModifier: number
  xpFromNewSkill: number
  maxSkillLevel: number
  maxSkillSuccessLevel: number
  charXPPerSkillLevel: number
  baseXPFromSkillUpgrade: number
  additionalXPRequiredPerSkillLevel: number
  startingXPToLevelUpSkill: number
  baseChanceToLearnNewSkill: number
  skillLearningBonusModifier: number
  skillTypeDifficultyBonus: Record<string, number>
  newSkillGenerationEnabled: boolean
}

export interface SuccessLevelSettings extends World {
  firstSuccessfulTierId: RefTo<'SuccessLevelSettings.tiers.id'>
  tiers: Bands<
    Count<
      {
        id: NonBlank<Unique<MaxLength<128>>>
        name: NonBlank<Unique<MaxLength<120>, true>>
        minScore?: Int | null
        maxScore?: Int<AtLeast<'minScore'>> | null
        prompt: MaxLength<5000>
        imageUrl?: MaxLength<2048>
      }[],
      20,
      2
    >,
    'minScore',
    'maxScore'
  >
}

export interface AttributeSettings extends World {
  attributeNames: Count<MaxLength<64>[], 30>
  startingAttributeValue: number
  startingAttributePoints: number
  attributeStatModifiers: Record<
    string,
    { variable: RefTo<'Resource' | 'AttributeSettings.attributeNames' | 'Skill', 'damage' | 'armor'>; amount: number }[]
  >
  maxStartingAttribute: number
  lowAttributeThreshold: number
  lowAttributeTraits: Record<string, string>
  attributeBonusModifier: number
  attributeDamageModifiers?: Record<string, number>
  attributeDamageReductionModifiers?: Record<string, number>
}

export interface CombatSettings extends World {
  tierXPRewards: {
    trivial: number
    weak: number
    average: number
    strong: number
    elite: number
    boss: number
    mythic: number
  }
  abilityCooldown: number
  abilityBonus: number
  npcDailyHealingAmount: number
  damageTypes: Count<MaxLength<60>[], 40>
  damageTypePresentation: Record<
    string,
    {
      emoji?: Pattern<'^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[#*0-9]\uFE0F?\u20E3|[\u200D\uFE0F\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}])+$'>
    }
  >
  abilityTiers?: Count<
    { id: MaxLength<128>; name: MaxLength<120>; cooldown: Int<Min<0>>; bonus: number; guidance?: MaxLength<2000> }[],
    10,
    1
  >
  defaultTierId?: RefTo<'CombatSettings.abilityTiers.id'>
  abilityLearningInterval?: Int<Min<0>>
}

export interface LocationSettings extends World {
  regionSize: number
  simpleRadius: number
  complexRadius: number
  regionLocationCount: number
  avgTravelDistance: number
  minTravelDistance: number
  newRegionGenerationEnabled: boolean
  encountersEnabled: boolean
  regionMapBorderFeatheringEnabled?: boolean
  imageVariants?: Only<'alpha', Count<ImageVariant[], 12>>
}

export interface ItemSettings extends World, Size<5000, 'tiers'> {
  currencyName: MaxLength<64>
  itemCategories: Count<MaxLength<60>[], 40>
  itemSlots: Count<{ slot: MaxLength<64>; category: Taxonomy<'ItemSettings.itemCategories', 60>; quantity: number }[], 60>
  startingItems: StartingItem[]
  tierGenerationEnabled?: boolean
  imageGenerationEnabled?: boolean
  tiers: Count<
    Record<
      Pattern<'^(?!(constructor|prototype)$)[a-z][a-z0-9_-]{0,47}$'>,
      {
        displayName: Unique<MaxLength<48>, true>
        color: Apart<40, Pattern<'^#[0-9a-fA-F]{6}$', '#000000'>>
        description: NonBlank
        rarityGuidance: Total<'description', 2000, NonBlank>
        generationAllowed: boolean
        valueRange: { min: Int<Min<0>>; max: Int<AtLeast<'min'>> }
        bonusPolicy?: {
          initialMaximumPicks?: Int<Min<0>>
          refinedMaximumPicks?: Int<AtLeast<'initialMaximumPicks', Min<0>>>
          allowedBonuses?: Count<
            (
              | { type: 'resource'; variable: RefTo<'Resource'>; min?: number; max?: AtLeast<'min'> }
              | { type: 'skill'; variable: RefTo<'Skill'>; min?: number; max?: AtLeast<'min'> }
              | { type: 'stat'; variable: 'damage' | 'armor'; min?: number; max?: AtLeast<'min'> }
              | { type: 'attribute'; variable: RefTo<'AttributeSettings.attributeNames'>; min?: number; max?: AtLeast<'min'> }
            )[],
            100
          >
        }
      }
    >,
    10,
    1
  >
}

export interface OtherSettings extends World {
  npcHealthPerLevel: number
  npcMinHealth: number
  visualNovelModeByDefault?: boolean
  alwaysRunNPCIntents?: boolean
}

export interface ProgressionSettings extends World {
  startingCharacterLevelUpRequirement: Int<Min<1>>
  extraRequiredXPPerCharacterLevel: Int<Min<0>>
  maxCharacterLevel: Int<Min<1>>
  abilityPointEveryLevels: Int<Min<1>>
  abilityPointsPerGrant: Int<Min<1>>
  attributePointEveryLevels: Int<Min<1>>
  attributePointsPerGrant: Int<Min<1>>
  maxAttributeValue: Int<Min<1>>
  traitPickEveryLevels: Int<Min<1>>
  traitPicksPerGrant: Int<Min<1>>
  locationDiscoveryXP: Int<Min<1>>
  levelUpTraitPool: RefTo<'Trait'>[]
  milestoneTitles: { levelGranted: Int<Min<1>>; title: string }[]
}

export interface TipSettings extends World {
  tips: string[]
  tipDisplayEnabled: boolean
  tipTurnInterval: number
  tipMinimumTurns: number
  tipMaximumTurns: number
}

export interface StorySettings extends World {
  worldBackground: MaxLength<5000>
  questGenerationGuidance?: MaxLength<5000>
}

export interface NarratorStyle extends World {
  value: MaxLength<2000>
}

export interface EncounterElements extends World {
  value: Record<string, string>
}

export interface CharacterCreationSettings extends World {
  customizationEnabled: FalseNeeds<'PremadeCharacter'>
  premadeCustomizationEnabled: boolean
}

export interface RandomNames extends World {
  male: string[]
  female: string[]
}

export interface GameplayMusicSettings extends World, Optional {
  characterCreationTrackId: RefTo<'GameplayMusicSettings.tracks'>
  tracks: Count<
    Record<
      NonBlank<MaxLength<128>>,
      {
        variants: Count<
          {
            title?: MaxLength<128>
            recordingNames?: { main?: MaxLength<128>; narration?: MaxLength<128>; gameplay?: MaxLength<128> }
            url?: AnyOf<'url' | 'narrationUrl' | 'gameplayUrl', HttpsUrl>
            narrationUrl?: HttpsUrl
            gameplayUrl?: HttpsUrl
          }[],
          12,
          1
        >
        matchTags?: Count<NonBlank<MaxLength<64>>[], 24>
        cues?: ('character-creation' | 'combat' | 'travel' | 'near-death' | 'dying' | 'dead' | 'recovery')[]
      }
    >,
    48
  >
}

export interface RelationshipStages extends World {
  value: Bands<
    { name: NonBlank<Unique<string, true>>; minScore: Int<Range<-100, 100>>; maxScore: Int<AtLeast<'minScore', Range<-100, 100>>> }[],
    'minScore',
    'maxScore',
    -100,
    100
  >
}

export interface Death extends World {
  permadeath: boolean
  instructions: MaxLength<4000>
}

export interface EndGame extends World {
  win: { endCondition: 'win'; instructions: string }
  lose: { endCondition: 'lose'; instructions: string }
  end: { endCondition: 'end'; instructions: string }
}

export interface AiInstructions extends World {
  value: Record<string, Record<string, JsonLength<MaxLength<5000, { generateNPCIntents: 8000 }>>>>
}

export interface NameFilterSettings extends World {
  value: Record<string, { replacements: MaxLength<64>[] }>
}

export interface AuthorSeeds extends World {
  value: Record<string, string>
}

export interface CharacterArchetypes extends World {
  value: Record<string, string>
}

export interface LocationArchetypes extends World {
  value: Record<string, string>
}

export interface RegionArchetypes extends World {
  value: Record<string, string>
}

export interface ImagePromptConfiguration extends World {
  npcs?: MaxLength<5000>
  locations?: MaxLength<5000>
  areas?: MaxLength<5000>
  regions?: MaxLength<5000>
  items?: Total<'npcs' | 'locations' | 'areas' | 'regions', 15000, MaxLength<5000>>
}

export interface ImageModelSource extends World {
  value?: string
}

export interface VideoModelSource extends World {
  value?: string
}

export interface CharacterCreationMusic extends World {
  value?: 'fantasy' | 'nonfantasy'
}

export interface BoxCollider2D extends Requires<'Transform'> {
  size: { x: Over<0>; y: Over<0> }
  offset?: Vector2
}

export interface BoxCollider extends Requires<'Transform'> {
  size: { x: Over<0>; y: Over<0>; z: Over<0> }
  center?: Vector3
}

export interface Camera extends Requires<'Transform'> {
  nearClipPlane: When<'projection', 'perspective', Over<0>, number>
  farClipPlane: Above<'nearClipPlane'>
  projection: 'orthographic' | 'perspective'
  orthographicSize?: When<'projection', 'orthographic', Over<0>>
  fieldOfView?: When<'projection', 'perspective', Between<0, 180>>
}

export interface CapsuleCollider extends Requires<'Transform'> {
  radius: Over<0>
  height: AtLeast<'radius', Over<0>, 2>
  direction?: 'x' | 'y' | 'z'
  center?: Vector3
}

export interface CircleCollider2D extends Requires<'Transform'> {
  radius: Over<0>
}

export interface FactionPresence extends Requires<'Place'> {
  factionIds: RefTo<'Faction'>[]
}

export interface Label extends Requires<'Transform'> {
  text: string
}

export interface MeshCollider extends Requires<'Transform'> {
  meshUrl: string
}

export interface MeshFilter {
  meshUrl: string
}

export interface MeshRenderer extends Requires<'MeshFilter' | 'Transform'> {}

export interface NPCLevelRange {
  min: Int<Min<1>>
  max: Int<AtLeast<'min'>>
}

export interface Place extends Requires<'Description' | 'Name'> {}

export interface PlacePaths {
  placeIds: RefTo<'Place'>[]
}

export interface SphereCollider extends Requires<'Transform'> {
  radius: Over<0>
  center?: Vector3
}

export interface Transform {
  position?: { x: number; y: number; z?: number }
  rotation?: Vector3
  scale?: Vector3
  parentId?: RefTo<'Transform'>
}

export interface VisualTags {
  tags: string[]
}

export interface StartingItems {
  items?: StartingItem[]
}

type StoryVideoId = Pattern<'^(?:trailer|[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$'>
type HttpsUrl = Pattern<'^https://[^\s/?#]', '', MaxLength<2048>>

type StartingItem = { item: RefTo<'ItemDefinition'>; quantity: number }

type Filter = { enabled: boolean; frequency: number }

type Shelf = { enabled: boolean; frequency: number; gainDb: number }

type Bell = { enabled: boolean; frequency: number; gainDb: number; q: number }

type EffectNPC = RefTo<'NPC', 'allSceneNPCs' | 'allPartyNPCs' | 'satisfyingNPCs'>
type ConditionNPC = RefTo<'NPC', 'anySceneNPC' | 'anyPartyNPC'>

type Effects = Nested<Effect[], 'party-realm' | 'party-region' | 'party-location' | 'party-area'>

type Effect =
  | { type: 'story'; instruction: MaxLength<1000> }
  | { type: 'quest-progress'; questId: RefTo<'Quest'> }
  | { type: 'quest-objective-reveal'; questId: RefTo<'Quest'>; objectiveId: RefTo<'Objective'> }
  | { type: 'quest-objective-complete'; questId: RefTo<'Quest'>; objectiveId: RefTo<'Objective'> }
  | {
      type: 'quest-next-step-set'
      questId: RefTo<'Quest'>
      text: string
      source: 'objective' | 'narrative-event'
    }
  | { type: 'quest-next-step-clear'; questId: RefTo<'Quest'> }
  | { type: 'party-next-step-set'; text: string; source: 'objective' | 'narrative-event' }
  | { type: 'party-next-step-clear' }
  | { type: 'quest-complete'; questId: RefTo<'Quest'> }
  | { type: 'narrative-event-start'; eventId: RefTo<'NarrativeEvent'> }
  | { type: 'music-track-set'; trackId: RefTo<'GameplayMusicSettings.tracks'> }
  | { type: 'music-track-clear' }
  | Only<'alpha', { type: 'location-image-variant-set'; variantKey: RefTo<'LocationSettings.imageVariants.key', 'day' | 'night'> }>
  | Only<'alpha', { type: 'location-image-variant-clear' }>
  | { operator: 'set'; value: RefTo<'Realm'>; type: 'party-realm' }
  | { operator: 'set'; value: RefTo<'Region'>; type: 'party-region' }
  | { operator: 'set'; value: RefTo<'Location'>; type: 'party-location' }
  | { operator: 'set'; value: RefTo<'Area'>; type: 'party-area' }
  | {
      type: 'time-of-day'
      operator: 'set'
      value: TimeOfDay
    }
  | { type: 'day'; operator: 'add' | 'subtract' | 'set'; value: Min<0> }
  | {
      operator: 'add' | 'subtract' | 'multiply' | 'divide' | 'set'
      value: number
      target?: 'allPlayers' | 'satisfyingPlayers'
      type: 'player-resource'
      resource: RefTo<'Resource'>
    }
  | {
      operator: 'add' | 'subtract' | 'set'
      value: Min<0>
      target?: 'allPlayers' | 'satisfyingPlayers'
      type: 'player-level'
    }
  | {
      operator: 'add' | 'subtract' | 'set'
      value: Min<0>
      target?: 'allPlayers' | 'satisfyingPlayers'
      type: 'player-experience'
    }
  | {
      operator: 'add' | 'subtract' | 'set'
      value: Min<0>
      target?: 'allPlayers' | 'satisfyingPlayers'
      type: 'player-skill'
      skill: RefTo<'Skill'>
    }
  | {
      operator: 'add' | 'subtract' | 'set'
      value: Min<0>
      target?: 'allPlayers' | 'satisfyingPlayers'
      type: 'player-attribute'
      attribute: RefTo<'AttributeSettings.attributeNames'>
    }
  | {
      operator: 'add' | 'subtract' | 'multiply' | 'divide' | 'set'
      value: number
      type: 'npc-relationship'
      npc: EffectNPC
    }
  | {
      operator: 'add' | 'subtract' | 'multiply' | 'divide' | 'set'
      value: number
      type: 'npc-health'
      npc: EffectNPC
    }
  | { operator: 'set' | 'toggle'; value?: boolean; type: 'npc-in-party'; npc: EffectNPC }
  | {
      operator: 'set'
      value: Only<'production' | 'beta', KeyOf<'npc', 'NPC.portraits', 510>> | Only<'alpha', KeyOf<'npc', 'Portrait.portraits', 510>>
      type: 'npc-portrait'
      npc: RefTo<'NPC'>
    }
  | { type: 'npc-placement'; npc: EffectNPC; operation: 'moveHere' | 'moveAway' }
  | {
      type: 'npc-placement'
      npc: EffectNPC
      operation: 'moveTo'
      location: RefTo<'Location', 'Wilderness'>
      area: RefTo<'Area', 'Wilderness'>
    }
  | {
      operator: 'set' | 'toggle'
      value?: boolean
      type: 'known-entity'
      entity: RefTo<'NPC' | 'Faction' | 'Realm' | 'Region' | 'Location'>
    }
  | {
      operator: 'set' | 'toggle'
      value?: boolean
      type: 'location-hidden'
      location: RefTo<'Location'>
    }
  | {
      type: 'location-move'
      location: RefTo<'Location'>
      operator: 'set' | 'add'
      x?: AnyOf<'x' | 'y' | 'region', number>
      y?: AnyOf<'x' | 'y' | 'region', number>
      region?: AnyOf<'x' | 'y' | 'region', RefTo<'Region'>>
    }
  | {
      operator: 'set'
      value: MaxLength<510>
      type: 'location-image'
      location: RefTo<'Location'>
      area?: RefTo<'Area'>
    }
  | {
      operator: 'set' | 'add' | 'remove'
      value: RefTo<'Trait'> | RefTo<'Trait'>[]
      target?: 'allPlayers' | 'satisfyingPlayers'
      type: 'player-traits'
    }
  | {
      target?: 'allPlayers' | 'satisfyingPlayers'
      type: 'player-abilities'
      operator: 'add' | 'remove'
      value: RefTo<'Ability'>
    }
  | {
      target?: 'allPlayers' | 'satisfyingPlayers'
      type: 'item-add'
      item: RefTo<'ItemDefinition'>
      quantity?: Min<1>
    }
  | {
      target?: 'allPlayers' | 'satisfyingPlayers'
      type: 'item-remove'
      item: RefTo<'ItemDefinition'>
      quantity?: Min<1>
    }
  | { operator: 'set'; value: RefTo<'Quest'>; type: 'quest-init' }
  | { operator: 'set'; value: RefTo<'Quest'>; type: 'quest-accept' }
  | { operator: 'set'; value: RefTo<'Quest'>; type: 'quest-plan' }
  | { operator: 'set'; value: JsonLength<MaxLength<100>>; type: 'write-string'; key: string }
  | {
      operator: 'add' | 'subtract' | 'multiply' | 'divide' | 'set'
      value: number
      type: 'write-number'
      key: string
    }
  | { operator: 'set' | 'toggle'; value?: boolean; type: 'write-boolean'; key: string }
  | {
      operator: 'set' | 'add' | 'remove'
      value: JsonLength<MaxLength<100>> | number | boolean | (JsonLength<MaxLength<100>> | number | boolean)[]
      type: 'write-array'
      key: string
    }
  | {
      type: 'win-game'
      endScope?: 'game' | 'players'
      othersOutcome?: 'won' | 'lost' | 'ended'
    }
  | {
      type: 'lose-game'
      endScope?: 'game' | 'players'
      othersOutcome?: 'won' | 'lost' | 'ended'
    }
  | {
      type: 'end-game'
      endScope?: 'game' | 'players'
      othersOutcome?: 'won' | 'lost' | 'ended'
    }

type QuestDestination = {
  kind: 'tracking' | 'existing' | 'newLocation'
  region?: When<'kind', 'newLocation', RefTo<'Region'>>
  name?: When<'kind', 'newLocation', string>
  location?: When<'kind', 'existing', RefTo<'Location'>>
  area?: RefTo<'Area'>
}

type CompletionCondition = { type: 'story'; query: string } | { type: 'narrative-event-completed'; eventId: RefTo<'NarrativeEvent'> }

type Requirement =
  | { type: 'resource'; variable: RefTo<'Resource'>; amount: number }
  | { type: 'skill'; variable: RefTo<'Skill'>; amount: number }
  | { type: 'trait'; variable: RefTo<'Trait'>; amount: number }
  | { type: 'attribute'; variable: RefTo<'AttributeSettings.attributeNames'>; amount: number }
  | { type: 'characterLevel'; amount: number }

type MinMax = { min: number; max: number }
type LevelRange = { min: Min<1>; max: Min<1> }

type Bonus =
  | { type: 'resource'; variable: RefTo<'Resource'>; value: number; pickCount?: Int<Min<1>> }
  | { type: 'skill'; variable: RefTo<'Skill'>; value: number; pickCount?: Int<Min<1>> }
  | { type: 'stat'; variable: 'damage' | 'armor'; value: number; pickCount?: Int<Min<1>> }
  | { type: 'attribute'; variable: RefTo<'AttributeSettings.attributeNames'>; value: number; pickCount?: Int<Min<1>> }

type Condition =
  | { type: 'story' | 'action'; query: MaxLength<1000> }
  | {
      operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'regex'
      value: JsonLength<MaxLength<100>>
      type: 'story-text'
    }
  | {
      operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'regex'
      value: JsonLength<MaxLength<100>>
      type: 'action-text'
    }
  | {
      type: 'action-success-level'
      operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
      value?: RefTo<'SuccessLevelSettings.tiers.name'> | null
    }
  | {
      operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
      value: number
      type: 'player-level'
    }
  | {
      operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
      value: number
      type: 'game-tick'
    }
  | {
      operator: 'equals' | 'notEquals'
      value: RefTo<'Realm'>
      type: 'party-realm'
    }
  | { operator: 'contains' | 'notContains' | 'regex'; value: JsonLength<MaxLength<100>>; type: 'party-realm' }
  | {
      operator: 'equals' | 'notEquals'
      value: RefTo<'Region'>
      type: 'party-region'
    }
  | { operator: 'contains' | 'notContains' | 'regex'; value: JsonLength<MaxLength<100>>; type: 'party-region' }
  | {
      operator: 'equals' | 'notEquals'
      value: RefTo<'Location', 'Wilderness'>
      type: 'party-location'
    }
  | { operator: 'contains' | 'notContains' | 'regex'; value: JsonLength<MaxLength<100>>; type: 'party-location' }
  | {
      operator: 'equals' | 'notEquals'
      value: RefTo<'Area'>
      type: 'party-area'
    }
  | { operator: 'contains' | 'notContains' | 'regex'; value: JsonLength<MaxLength<100>>; type: 'party-area' }
  | {
      operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'regex'
      value: JsonLength<MaxLength<100>>
      type: 'time-of-day'
    }
  | {
      operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
      value: number
      type: 'day'
    }
  | {
      operator: 'equals' | 'notEquals'
      value: RefTo<'StoryStart'>
      type: 'story-start'
    }
  | { operator: 'contains' | 'notContains' | 'regex'; value: JsonLength<MaxLength<100>>; type: 'story-start' }
  | {
      operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
      value: number
      type: 'player-resource'
      resource: RefTo<'Resource'>
    }
  | {
      operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
      value: number
      type: 'skill-value'
      skill: RefTo<'Skill'>
    }
  | {
      operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
      value: number
      type: 'player-item'
      item: RefTo<'ItemDefinition'>
    }
  | {
      operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
      value: number
      type: 'npc-relationship'
      npc: ConditionNPC
    }
  | {
      operator: 'equals' | 'notEquals'
      value: RefTo<'RelationshipStages.value.name'>
      type: 'npc-relationship-stage'
      npc: ConditionNPC
    }
  | { operator: 'contains' | 'notContains' | 'regex'; value: JsonLength<MaxLength<100>>; type: 'npc-relationship-stage'; npc: ConditionNPC }
  | {
      operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
      value: number
      type: 'npc-health'
      npc: ConditionNPC
    }
  | {
      operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
      value: number
      type: 'npc-health-percent'
      npc: ConditionNPC
    }
  | { operator: 'equals' | 'notEquals'; value: boolean; type: 'npc-in-scene'; npc: ConditionNPC }
  | { operator: 'equals' | 'notEquals'; value: boolean; type: 'npc-in-party'; npc: ConditionNPC }
  | {
      operator: 'equals' | 'notEquals'
      value: RefTo<'Realm'>
      type: 'npc-realm'
      npc: ConditionNPC
    }
  | { operator: 'contains' | 'notContains' | 'regex'; value: JsonLength<MaxLength<100>>; type: 'npc-realm'; npc: ConditionNPC }
  | {
      operator: 'equals' | 'notEquals'
      value: RefTo<'Region'>
      type: 'npc-region'
      npc: ConditionNPC
    }
  | { operator: 'contains' | 'notContains' | 'regex'; value: JsonLength<MaxLength<100>>; type: 'npc-region'; npc: ConditionNPC }
  | {
      operator: 'equals' | 'notEquals'
      value: RefTo<'Location'>
      type: 'npc-location'
      npc: ConditionNPC
    }
  | { operator: 'contains' | 'notContains' | 'regex'; value: JsonLength<MaxLength<100>>; type: 'npc-location'; npc: ConditionNPC }
  | {
      operator: 'equals' | 'notEquals'
      value: RefTo<'Area'>
      type: 'npc-area'
      npc: ConditionNPC
    }
  | { operator: 'contains' | 'notContains' | 'regex'; value: JsonLength<MaxLength<100>>; type: 'npc-area'; npc: ConditionNPC }
  | { operator: 'equals' | 'notEquals'; value: boolean; type: 'npc-in-combat'; npc: ConditionNPC }
  | {
      operator: 'equals' | 'notEquals'
      value: RefTo<'NPCType'>
      type: 'npc-type'
      npc: ConditionNPC
    }
  | { operator: 'contains' | 'notContains' | 'regex'; value: JsonLength<MaxLength<100>>; type: 'npc-type'; npc: ConditionNPC }
  | {
      operator: 'equals' | 'notEquals'
      value: boolean
      type: 'known-entity'
      entity: RefTo<'NPC' | 'Faction' | 'Realm' | 'Region' | 'Location'>
    }
  | {
      operator: 'contains' | 'notContains'
      value: RefTo<'Trait'>
      type: 'player-traits'
    }
  | {
      operator: 'contains' | 'notContains'
      value: RefTo<'Quest'>
      type: 'quests-completed'
    }
  | {
      operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'regex'
      value: JsonLength<MaxLength<100>>
      type: 'quest-status'
      questId: RefTo<'Quest'>
    }
  | {
      operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'regex'
      value: JsonLength<MaxLength<100>>
      type: 'narrative-event-status'
      eventId: RefTo<'NarrativeEvent'>
    }
  | {
      operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'regex'
      value: JsonLength<MaxLength<100>>
      type: 'read-string'
      key: string
    }
  | {
      operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
      value: number
      type: 'read-number'
      key: string
    }
  | { operator: 'equals' | 'notEquals'; value: boolean; type: 'read-boolean'; key: string }
  | {
      operator: 'contains' | 'notContains'
      value: JsonLength<MaxLength<100>> | number | boolean
      type: 'read-array'
      key: string
    }

type TimeOfDay = 'dawn' | 'morning' | 'noon' | 'afternoon' | 'evening' | 'night' | 'midnight'

type ImageVariantOverride = {
  mode?: 'auto' | 'manual' | 'disabled'
  imageUrl?: When<'mode', 'manual', NonBlank, string>
  promptGuidance?: MaxLength<300>
}

type ImageVariant = {
  key: Unique<Pattern<'^(?!none$)[a-z0-9][a-z0-9_-]{0,39}$'>>
  name: NonBlank<MaxLength<60>>
  enabled?: boolean
  scope?: 'outdoor' | 'all'
  match?: 'all' | 'any'
  timeOfDay?: Count<TimeOfDay[], 7>
  conditions?: Count<ImageVariantCondition[], 8>
  description?: MaxLength<240>
  promptGuidance?: MaxLength<500>
  autoGenerate?: boolean
}

type ImageVariantCondition =
  | {
      operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
      value: number
      type: 'game-tick' | 'day'
    }
  | { operator: 'equals' | 'notEquals'; value: RefTo<'Realm'>; type: 'party-realm' }
  | { operator: 'contains' | 'notContains'; value: string; type: 'party-realm' }
  | { operator: 'equals' | 'notEquals'; value: RefTo<'Region'>; type: 'party-region' }
  | { operator: 'contains' | 'notContains'; value: string; type: 'party-region' }
  | { operator: 'equals' | 'notEquals'; value: RefTo<'Location'>; type: 'party-location' }
  | { operator: 'contains' | 'notContains'; value: string; type: 'party-location' }
  | { operator: 'equals' | 'notEquals'; value: RefTo<'Area'>; type: 'party-area' }
  | { operator: 'contains' | 'notContains'; value: string; type: 'party-area' }
  | { operator: 'equals' | 'notEquals'; value: RefTo<'StoryStart'>; type: 'story-start' }
  | { operator: 'contains' | 'notContains'; value: string; type: 'story-start' }
  | { operator: 'equals' | 'notEquals' | 'contains' | 'notContains'; value: string; type: 'time-of-day' }
  | { operator: 'equals' | 'notEquals' | 'contains' | 'notContains'; value: string; type: 'quest-status'; questId: RefTo<'Quest'> }
  | {
      operator: 'equals' | 'notEquals' | 'contains' | 'notContains'
      value: string
      type: 'narrative-event-status'
      eventId: RefTo<'NarrativeEvent'>
    }
  | { operator: 'equals' | 'notEquals' | 'contains' | 'notContains'; value: string; type: 'read-string'; key: NonBlank }
  | {
      operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
      value: number
      type: 'read-number'
      key: NonBlank
    }
  | { operator: 'equals' | 'notEquals'; value: boolean; type: 'read-boolean'; key: NonBlank }
  | { operator: 'contains' | 'notContains'; value: string | number | boolean; type: 'read-array'; key: NonBlank }

type Shot = { establishingShot?: ImageShot }

type ImageShot = { crop: Crop; imageUrl?: string }

type Vector2 = { x: number; y: number }

type Vector3 = { x: number; y: number; z: number }

type Crop = { focus: Vector2; zoom: number }
