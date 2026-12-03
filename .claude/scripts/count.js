#!/usr/bin/env node

/**
 * Voyage World Config Character Counter
 *
 * Analyzes a world config JSON and reports character counts per section,
 * comparing against documented limits.
 *
 * Usage:
 *   node count.js <world.json> [--json]
 *   node count.js my-world.json
 *   node count.js my-world.json --json > report.json
 *
 * Reports:
 *   - Total config size
 *   - Section-level character counts vs limits
 *   - Individual field counts for fields with limits
 *   - Count limits (story starts, triggers, abilities, etc.)
 */

const fs = require('fs');
const path = require('path');

// Section character limits (from validation.md)
// The value a section limit measures: itemSettings is measured without its
// tiers, which have their own limit under 'itemSettings.tiers'.
function sectionValue(config, section) {
  if (section === 'itemSettings') {
    if (!config.itemSettings) return undefined;
    const { tiers, ...rest } = config.itemSettings;
    return rest;
  }
  if (section === 'itemSettings.tiers') return config.itemSettings?.tiers;
  return config[section];
}

const SECTION_LIMITS = {
  worldLore: 1_000_000,
  npcs: 2_000_000,
  locations: 2_000_000,
  npcTypes: 500_000,
  itemTypes: 250_000,
  factions: 100_000,
  regions: 500_000,
  realms: 100_000,
  traits: 1_750_000,
  traitCategories: 100_000,
  // itemSettings excluding tiers; the tiers have their own limit
  itemSettings: 5_000,
  'itemSettings.tiers': 200_000,
  gameModes: 100_000,
  nameFilterSettings: 150_000,
};

// Total config limit
const TOTAL_CONFIG_LIMIT = 12_500_000;

// Field character limits
const FIELD_LIMITS = {
  'storySettings.worldBackground': 5_000,
  'storySettings.questGenerationGuidance': 5_000,
  narratorStyle: 2_000,
  'death.instructions': 4_000,
  'itemSettings.currencyName': 64,
};

// Individual entry limits
const ENTRY_LIMITS = {
  worldLore: { text: 4_000 },
  storyStarts: { combined: 8_000 },
  itemTypes: { description: 4_000 },
  factions: { basicInfo: 4_000, hiddenInfo: 4_000 },
  npcTypes: { description: 8_000 },
  npcs: { combined: 8_000 },
  regions: { basicInfo: 4_000, hiddenInfo: 4_000 },
  locations: { basicInfo: 4_000, hiddenInfo: 4_000 },
  traits: { textTotal: 6_000 }, // description + traitNarrativeEffects combined
  abilities: { description: 2_000 },
  realms: { basicInfo: 100_000 },
};

// Count limits
const COUNT_LIMITS = {
  storyStarts: 101,
  semanticTriggers: 500, // triggers with story/action conditions
  mechanicalTriggers: 4_000, // triggers without story/action conditions
  abilities: 1_500,
  skills: 250,
  successTiers: 20, // successLevelSettings.tiers; the engine also requires at least 2
  triggerConditions: 5, // per trigger
  triggerEffects: 10, // per trigger
  triggerSize: 10_000, // per trigger
  abilityRequirements: 10, // per ability
  traitRequirements: 10, // per trait
  startingTraitSelections: 40, // sum of traitCategories[].maxSelections
  premadeCharacters: 100,
  itemCategories: 40,
  itemSlots: 60,
  damageTypes: 40,
  attributeNames: 30,
};

// Settings list entry limits: per-element character limits for settings arrays
const SETTINGS_ENTRY_LIMITS = {
  itemCategory: 60, // each itemSettings.itemCategories entry
  itemSlotName: 64, // each itemSettings.itemSlots[].slot
  itemSlotCategory: 60, // each itemSettings.itemSlots[].category
  damageType: 60, // each combatSettings.damageTypes entry
  attributeName: 64, // each attributeSettings.attributeNames entry
  nameFilterReplacement: 64, // each nameFilterSettings replacement string
  premadeCharacter: 20_000, // per-character JSON length
};

// AI instruction limits (per task; some tasks get larger combined allowances)
const AI_INSTRUCTION_INDIVIDUAL_LIMIT = 5_000;
const AI_INSTRUCTION_COMBINED_LIMIT = 20_000;
const AI_INSTRUCTION_INDIVIDUAL_LIMIT_NPC_INTENTS = 8_000;
const AI_INSTRUCTION_COMBINED_LIMIT_BY_TASK = {
  generateStory: 30_000,
  generateNPCIntents: 40_000,
  generateNPCUpdates: 24_000,
  generateNPCDetails: 26_000,
};

// Game mode field limits (per mode)
const GAME_MODE_FIELD_LIMITS = {
  name: 120,
  description: 500,
  instructions: 5_000,
  askTheNarratorPrompt: 1_000,
  npcIntentInstructions: 5_000,
};

// Image prompt configuration limits
const IMAGE_PROMPT_INSTRUCTION_LIMIT = 5_000; // per entity type
const IMAGE_PROMPT_TOTAL_LIMIT = 15_000; // all entity types combined

// Trigger field limits
const TRIGGER_FIELD_LIMITS = {
  conditionQuery: 1_000,
  conditionValue: 100,
  effectInstruction: 1_000,
  effectValue: 100,
};

// Area description limit
const AREA_DESCRIPTION_LIMIT = 4_000;

function getJsonLength(obj) {
  // Use pretty-printing (2-space indent) to match how world configs are stored
  return JSON.stringify(obj, null, 2).length;
}

function formatNumber(n) {
  return n.toLocaleString();
}

function formatPercent(used, limit) {
  const pct = ((used / limit) * 100).toFixed(1);
  return `${pct}%`;
}

function getStatus(used, limit) {
  const pct = used / limit;
  if (pct >= 1) return '🔴 OVER';
  if (pct >= 0.9) return '🟠 90%+';
  if (pct >= 0.75) return '🟡 75%+';
  return '🟢 OK';
}

function analyzeConfig(config) {
  const result = {
    total: {
      used: getJsonLength(config),
      limit: TOTAL_CONFIG_LIMIT,
    },
    sections: {},
    fields: {},
    entries: {
      oversized: [],
      warnings: [],
    },
    counts: {},
    aiInstructions: {
      individual: [],
      perTask: [],
    },
    triggers: {
      oversizedConditions: [],
      oversizedEffects: [],
      tooManyConditions: [],
      tooManyEffects: [],
      oversizedTriggers: [],
    },
    slides: {
      oversized: [],
    },
    areas: {
      oversized: [],
    },
    gameModes: {
      oversizedFields: [],
    },
    imagePrompts: {
      oversized: [],
      total: null,
    },
    settingsEntries: {
      oversized: [],
    },
  };

  // Section limits
  for (const [section, limit] of Object.entries(SECTION_LIMITS)) {
    const value = sectionValue(config, section);
    if (value !== undefined) {
      result.sections[section] = {
        used: getJsonLength(value),
        limit,
      };
    }
  }

  // Realm basicInfo limits (special handling)
  if (config.realms) {
    for (const [realmId, realm] of Object.entries(config.realms)) {
      if (realm.basicInfo) {
        const len = realm.basicInfo.length;
        if (len > ENTRY_LIMITS.realms.basicInfo) {
          result.entries.oversized.push({
            path: `realms.${realmId}.basicInfo`,
            used: len,
            limit: ENTRY_LIMITS.realms.basicInfo,
          });
        }
      }
    }
  }

  // Field limits
  if (config.storySettings?.worldBackground) {
    const len = config.storySettings.worldBackground.length;
    result.fields['storySettings.worldBackground'] = {
      used: len,
      limit: FIELD_LIMITS['storySettings.worldBackground'],
    };
  }

  if (config.storySettings?.questGenerationGuidance) {
    const len = config.storySettings.questGenerationGuidance.length;
    result.fields['storySettings.questGenerationGuidance'] = {
      used: len,
      limit: FIELD_LIMITS['storySettings.questGenerationGuidance'],
    };
  }

  if (config.narratorStyle) {
    const len = config.narratorStyle.length;
    result.fields['narratorStyle'] = {
      used: len,
      limit: FIELD_LIMITS['narratorStyle'],
    };
  }

  if (config.death?.instructions) {
    const len = config.death.instructions.length;
    result.fields['death.instructions'] = {
      used: len,
      limit: FIELD_LIMITS['death.instructions'],
    };
  }

  // Count limits
  if (config.storyStarts) {
    const count = Array.isArray(config.storyStarts)
      ? config.storyStarts.length
      : Object.keys(config.storyStarts).length;
    result.counts.storyStarts = { used: count, limit: COUNT_LIMITS.storyStarts };
  }

  if (config.triggerDefinitions) {
    const triggerValues = Array.isArray(config.triggerDefinitions) ? config.triggerDefinitions : Object.values(config.triggerDefinitions);
    const hasSemantic = (trigger) =>
      trigger.conditions && trigger.conditions.some((c) => c.type === 'story' || c.type === 'action');
    let semanticCount = 0;
    let mechanicalCount = 0;
    for (const trigger of triggerValues) {
      if (hasSemantic(trigger)) semanticCount++;
      else mechanicalCount++;
    }
    result.counts.semanticTriggers = { used: semanticCount, limit: COUNT_LIMITS.semanticTriggers };
    result.counts.mechanicalTriggers = { used: mechanicalCount, limit: COUNT_LIMITS.mechanicalTriggers };
  }

  if (config.abilities) {
    const count = Object.keys(config.abilities).length;
    result.counts.abilities = { used: count, limit: COUNT_LIMITS.abilities };
  }

  if (config.skills) {
    const count = Object.keys(config.skills).length;
    result.counts.skills = { used: count, limit: COUNT_LIMITS.skills };
  }

  if (Array.isArray(config.successLevelSettings?.tiers)) {
    result.counts.successTiers = { used: config.successLevelSettings.tiers.length, limit: COUNT_LIMITS.successTiers };
  }

  // itemSettings.currencyName field limit
  if (config.itemSettings && typeof config.itemSettings.currencyName === 'string') {
    result.fields['itemSettings.currencyName'] = {
      used: config.itemSettings.currencyName.length,
      limit: FIELD_LIMITS['itemSettings.currencyName'],
    };
  }

  // Settings array count limits
  if (config.premadeCharacters && typeof config.premadeCharacters === 'object') {
    result.counts.premadeCharacters = { used: Object.keys(config.premadeCharacters).length, limit: COUNT_LIMITS.premadeCharacters };
  }
  if (Array.isArray(config.itemSettings?.itemCategories)) {
    result.counts.itemCategories = { used: config.itemSettings.itemCategories.length, limit: COUNT_LIMITS.itemCategories };
  }
  if (Array.isArray(config.itemSettings?.itemSlots)) {
    result.counts.itemSlots = { used: config.itemSettings.itemSlots.length, limit: COUNT_LIMITS.itemSlots };
  }
  if (Array.isArray(config.combatSettings?.damageTypes)) {
    result.counts.damageTypes = { used: config.combatSettings.damageTypes.length, limit: COUNT_LIMITS.damageTypes };
  }
  if (Array.isArray(config.attributeSettings?.attributeNames)) {
    result.counts.attributeNames = { used: config.attributeSettings.attributeNames.length, limit: COUNT_LIMITS.attributeNames };
  }

  // Starting trait selections (sum of traitCategories[].maxSelections)
  if (config.traitCategories && typeof config.traitCategories === 'object') {
    const totalSelections = Object.values(config.traitCategories).reduce((sum, category) => {
      const n = category?.maxSelections;
      return sum + (typeof n === 'number' && n > 0 ? n : 0);
    }, 0);
    result.counts.startingTraitSelections = { used: totalSelections, limit: COUNT_LIMITS.startingTraitSelections };
  }

  // Settings list per-entry character limits
  const pushSettingsEntry = (path, used, limit) => {
    if (used > limit) result.settingsEntries.oversized.push({ path, used, limit });
  };
  (config.itemSettings?.itemCategories ?? []).forEach((cat, i) => {
    if (typeof cat === 'string') pushSettingsEntry(`itemSettings.itemCategories[${i}]`, cat.length, SETTINGS_ENTRY_LIMITS.itemCategory);
  });
  (config.itemSettings?.itemSlots ?? []).forEach((slot, i) => {
    if (slot && typeof slot.slot === 'string') pushSettingsEntry(`itemSettings.itemSlots[${i}].slot`, slot.slot.length, SETTINGS_ENTRY_LIMITS.itemSlotName);
    if (slot && typeof slot.category === 'string') pushSettingsEntry(`itemSettings.itemSlots[${i}].category`, slot.category.length, SETTINGS_ENTRY_LIMITS.itemSlotCategory);
  });
  (config.combatSettings?.damageTypes ?? []).forEach((dt, i) => {
    if (typeof dt === 'string') pushSettingsEntry(`combatSettings.damageTypes[${i}]`, dt.length, SETTINGS_ENTRY_LIMITS.damageType);
  });
  (config.attributeSettings?.attributeNames ?? []).forEach((an, i) => {
    if (typeof an === 'string') pushSettingsEntry(`attributeSettings.attributeNames[${i}]`, an.length, SETTINGS_ENTRY_LIMITS.attributeName);
  });
  if (config.nameFilterSettings && typeof config.nameFilterSettings === 'object') {
    for (const [key, entry] of Object.entries(config.nameFilterSettings)) {
      const replacements = entry?.replacements;
      if (Array.isArray(replacements)) {
        replacements.forEach((rep, i) => {
          if (typeof rep === 'string') pushSettingsEntry(`nameFilterSettings.${key}.replacements[${i}]`, rep.length, SETTINGS_ENTRY_LIMITS.nameFilterReplacement);
        });
      }
    }
  }
  for (const [id, pc] of Object.entries(config.premadeCharacters ?? {})) {
    pushSettingsEntry(`premadeCharacters.${id}${pc?.name ? ` (${pc.name})` : ''}`, getJsonLength(pc), SETTINGS_ENTRY_LIMITS.premadeCharacter);
  }

  // Entry-level analysis
  const analyzeEntries = (section, entries, limits) => {
    if (!entries) return;
    const items = Array.isArray(entries) ? entries : Object.entries(entries);

    for (const item of items) {
      const [id, entry] = Array.isArray(entries) ? [items.indexOf(item), item] : item;

      if (!entry || typeof entry !== 'object') continue;

      // Check combined length for NPCs
      if (section === 'npcs' && limits.combined) {
        const combined = getJsonLength(entry);
        if (combined > limits.combined) {
          result.entries.oversized.push({
            path: `${section}.${id}`,
            used: combined,
            limit: limits.combined,
            type: 'combined',
          });
        }
      }

      // Check story starts combined
      if (section === 'storyStarts' && limits.combined) {
        const combined = getJsonLength(entry);
        if (combined > limits.combined) {
          result.entries.oversized.push({
            path: `${section}[${id}]`,
            used: combined,
            limit: limits.combined,
            type: 'combined',
          });
        }
      }

      // Check trait text total (description + traitNarrativeEffects share one budget)
      if (section === 'traits' && limits.textTotal) {
        const description = typeof entry.description === 'string' ? entry.description : '';
        const narrativeEffects = typeof entry.traitNarrativeEffects === 'string' ? entry.traitNarrativeEffects : '';
        const total = description.length + narrativeEffects.length;
        const traitPath = `${section}.${id} (description + traitNarrativeEffects)`;
        if (total > limits.textTotal) {
          result.entries.oversized.push({
            path: traitPath,
            used: total,
            limit: limits.textTotal,
            type: 'combined',
          });
        } else if (total > limits.textTotal * 0.9) {
          result.entries.warnings.push({
            path: traitPath,
            used: total,
            limit: limits.textTotal,
          });
        }
      }

      // Check individual fields
      for (const [field, limit] of Object.entries(limits)) {
        if (field === 'combined' || field === 'textTotal') continue;
        if (entry[field] && typeof entry[field] === 'string') {
          const len = entry[field].length;
          if (len > limit) {
            result.entries.oversized.push({
              path: `${section}.${id}.${field}`,
              used: len,
              limit,
            });
          } else if (len > limit * 0.9) {
            result.entries.warnings.push({
              path: `${section}.${id}.${field}`,
              used: len,
              limit,
            });
          }
        }
      }
    }
  };

  for (const [section, limits] of Object.entries(ENTRY_LIMITS)) {
    if (section !== 'realms') {
      // realms handled separately above
      analyzeEntries(section, config[section], limits);
    }
  }

  // AI Instructions analysis (limits are per task; generateNPCIntents gets a larger allowance).
  // Tasks are objects keyed by section name (legacy arrays are still read). Each section is
  // measured as text; the combined cap is measured on the task's compact JSON, as the engine
  // does, but without the engine-default free-growth credit, so this reading runs slightly
  // conservative. validate.js applies the credited figure.
  if (config.aiInstructions) {
    for (const [taskId, taskInstructions] of Object.entries(config.aiInstructions)) {
      const individualLimit = taskId === 'generateNPCIntents'
        ? AI_INSTRUCTION_INDIVIDUAL_LIMIT_NPC_INTENTS
        : AI_INSTRUCTION_INDIVIDUAL_LIMIT;
      const combinedLimit = AI_INSTRUCTION_COMBINED_LIMIT_BY_TASK[taskId]
        ?? AI_INSTRUCTION_COMBINED_LIMIT;
      const isArrayShape = Array.isArray(taskInstructions);
      const sections = isArrayShape
        ? taskInstructions.map((instr, i) => [String(i), typeof instr === 'string' ? instr : instr?.instruction])
        : taskInstructions && typeof taskInstructions === 'object'
          ? Object.entries(taskInstructions)
          : [];
      for (const [key, text] of sections) {
        if (typeof text !== 'string') continue;
        if (text.length > individualLimit) {
          result.aiInstructions.individual.push({
            path: isArrayShape ? `aiInstructions.${taskId}[${key}]` : `aiInstructions.${taskId}.${key}`,
            used: text.length,
            limit: individualLimit,
          });
        }
      }
      result.aiInstructions.perTask.push({
        path: `aiInstructions.${taskId}`,
        used: getJsonLength(taskInstructions),
        limit: combinedLimit,
      });
    }
  }

  // Game mode field analysis
  if (config.gameModes && typeof config.gameModes === 'object') {
    for (const [modeKey, mode] of Object.entries(config.gameModes)) {
      if (!mode || typeof mode !== 'object') continue;
      for (const [field, limit] of Object.entries(GAME_MODE_FIELD_LIMITS)) {
        const value = mode[field];
        if (typeof value === 'string' && value.length > limit) {
          result.gameModes.oversizedFields.push({
            path: `gameModes.${modeKey}.${field}`,
            used: value.length,
            limit,
          });
        }
      }
    }
  }

  // Image prompt configuration analysis
  if (config.imagePromptConfiguration && typeof config.imagePromptConfiguration === 'object') {
    let imagePromptTotal = 0;
    for (const entityType of ['npcs', 'locations', 'areas', 'regions', 'items']) {
      const prompt = config.imagePromptConfiguration[entityType];
      if (typeof prompt !== 'string') continue;
      imagePromptTotal += prompt.length;
      if (prompt.length > IMAGE_PROMPT_INSTRUCTION_LIMIT) {
        result.imagePrompts.oversized.push({
          path: `imagePromptConfiguration.${entityType}`,
          used: prompt.length,
          limit: IMAGE_PROMPT_INSTRUCTION_LIMIT,
        });
      }
    }
    result.imagePrompts.total = { used: imagePromptTotal, limit: IMAGE_PROMPT_TOTAL_LIMIT };
  }

  // Trigger analysis
  if (config.triggerDefinitions) {
    const triggers = Array.isArray(config.triggerDefinitions)
      ? config.triggerDefinitions
      : Object.values(config.triggerDefinitions);

    for (let i = 0; i < triggers.length; i++) {
      const trigger = triggers[i];
      const triggerPath = Array.isArray(config.triggerDefinitions) ? `triggerDefinitions[${i}]` : `triggerDefinitions.${i}`;

      // Check trigger total size
      const triggerSize = JSON.stringify(trigger).length;
      if (triggerSize > COUNT_LIMITS.triggerSize) {
        result.triggers.oversizedTriggers.push({
          path: triggerPath,
          used: triggerSize,
          limit: COUNT_LIMITS.triggerSize,
        });
      }

      // Check condition count
      if (trigger.conditions && trigger.conditions.length > COUNT_LIMITS.triggerConditions) {
        result.triggers.tooManyConditions.push({
          path: triggerPath,
          used: trigger.conditions.length,
          limit: COUNT_LIMITS.triggerConditions,
        });
      }

      // Check effect count
      if (trigger.effects && trigger.effects.length > COUNT_LIMITS.triggerEffects) {
        result.triggers.tooManyEffects.push({
          path: triggerPath,
          used: trigger.effects.length,
          limit: COUNT_LIMITS.triggerEffects,
        });
      }

      // Check condition field lengths
      if (trigger.conditions) {
        for (let j = 0; j < trigger.conditions.length; j++) {
          const cond = trigger.conditions[j];
          if (cond.query && cond.query.length > TRIGGER_FIELD_LIMITS.conditionQuery) {
            result.triggers.oversizedConditions.push({
              path: `${triggerPath}.conditions[${j}].query`,
              used: cond.query.length,
              limit: TRIGGER_FIELD_LIMITS.conditionQuery,
            });
          }
          if (
            cond.value &&
            typeof cond.value === 'string' &&
            cond.value.length > TRIGGER_FIELD_LIMITS.conditionValue
          ) {
            result.triggers.oversizedConditions.push({
              path: `${triggerPath}.conditions[${j}].value`,
              used: cond.value.length,
              limit: TRIGGER_FIELD_LIMITS.conditionValue,
            });
          }
        }
      }

      // Check effect field lengths
      if (trigger.effects) {
        for (let j = 0; j < trigger.effects.length; j++) {
          const effect = trigger.effects[j];
          if (
            effect.instruction &&
            effect.instruction.length > TRIGGER_FIELD_LIMITS.effectInstruction
          ) {
            result.triggers.oversizedEffects.push({
              path: `${triggerPath}.effects[${j}].instruction`,
              used: effect.instruction.length,
              limit: TRIGGER_FIELD_LIMITS.effectInstruction,
            });
          }
          if (
            effect.value &&
            typeof effect.value === 'string' &&
            effect.value.length > TRIGGER_FIELD_LIMITS.effectValue
          ) {
            result.triggers.oversizedEffects.push({
              path: `${triggerPath}.effects[${j}].value`,
              used: effect.value.length,
              limit: TRIGGER_FIELD_LIMITS.effectValue,
            });
          }
        }
      }
    }
  }

  // Location area descriptions
  if (config.locations) {
    for (const [locId, location] of Object.entries(config.locations)) {
      if (location.areas) {
        for (const [areaId, area] of Object.entries(location.areas)) {
          if (area.description && area.description.length > AREA_DESCRIPTION_LIMIT) {
            result.areas.oversized.push({
              path: `locations.${locId}.areas.${areaId}.description`,
              used: area.description.length,
              limit: AREA_DESCRIPTION_LIMIT,
            });
          }
        }
      }
    }
  }

  // Ability requirements count
  if (config.abilities) {
    for (const [abilityId, ability] of Object.entries(config.abilities)) {
      if (ability.requirements && ability.requirements.length > COUNT_LIMITS.abilityRequirements) {
        result.entries.oversized.push({
          path: `abilities.${abilityId}.requirements`,
          used: ability.requirements.length,
          limit: COUNT_LIMITS.abilityRequirements,
          type: 'count',
        });
      }
    }
  }

  // Trait requirements count
  if (config.traits) {
    for (const [traitId, trait] of Object.entries(config.traits)) {
      if (trait.requirements && trait.requirements.length > COUNT_LIMITS.traitRequirements) {
        result.entries.oversized.push({
          path: `traits.${traitId}.requirements`,
          used: trait.requirements.length,
          limit: COUNT_LIMITS.traitRequirements,
          type: 'count',
        });
      }
    }
  }

  return result;
}

function printReport(result, inputPath) {
  console.log('═'.repeat(70));
  console.log('  VOYAGE WORLD CONFIG CHARACTER COUNT REPORT');
  console.log(`  File: ${path.basename(inputPath)}`);
  console.log('═'.repeat(70));

  // Total
  console.log('\n📊 TOTAL CONFIG SIZE');
  console.log('─'.repeat(50));
  const totalStatus = getStatus(result.total.used, result.total.limit);
  console.log(
    `  ${formatNumber(result.total.used)} / ${formatNumber(result.total.limit)} characters  ${formatPercent(result.total.used, result.total.limit)}  ${totalStatus}`
  );

  // Sections
  console.log('\n📦 SECTION SIZES');
  console.log('─'.repeat(50));

  const sortedSections = Object.entries(result.sections).sort((a, b) => b[1].used - a[1].used);

  for (const [section, data] of sortedSections) {
    const status = getStatus(data.used, data.limit);
    const pct = formatPercent(data.used, data.limit);
    console.log(`  ${section.padEnd(20)} ${formatNumber(data.used).padStart(10)} / ${formatNumber(data.limit).padStart(10)}  ${pct.padStart(7)}  ${status}`);
  }

  // Fields
  if (Object.keys(result.fields).length > 0) {
    console.log('\n📝 FIELD SIZES');
    console.log('─'.repeat(50));
    for (const [field, data] of Object.entries(result.fields)) {
      const status = getStatus(data.used, data.limit);
      const pct = formatPercent(data.used, data.limit);
      console.log(`  ${field.padEnd(35)} ${formatNumber(data.used).padStart(7)} / ${formatNumber(data.limit).padStart(7)}  ${pct.padStart(7)}  ${status}`);
    }
  }

  // Counts
  if (Object.keys(result.counts).length > 0) {
    console.log('\n🔢 ELEMENT COUNTS');
    console.log('─'.repeat(50));
    for (const [element, data] of Object.entries(result.counts)) {
      const status = getStatus(data.used, data.limit);
      const pct = formatPercent(data.used, data.limit);
      console.log(`  ${element.padEnd(20)} ${String(data.used).padStart(5)} / ${String(data.limit).padStart(5)}  ${pct.padStart(7)}  ${status}`);
    }
  }

  // AI Instructions (combined limit is per task)
  const aiTasksWithContent = result.aiInstructions.perTask.filter((task) => task.used > 0);
  if (aiTasksWithContent.length > 0) {
    console.log('\n🤖 AI INSTRUCTIONS (combined per task)');
    console.log('─'.repeat(50));
    for (const task of aiTasksWithContent) {
      const status = getStatus(task.used, task.limit);
      const pct = formatPercent(task.used, task.limit);
      console.log(`  ${task.path.padEnd(40)} ${formatNumber(task.used).padStart(7)} / ${formatNumber(task.limit).padStart(7)}  ${pct.padStart(7)}  ${status}`);
    }
    if (result.aiInstructions.individual.length > 0) {
      console.log('\n  Individual instructions over limit:');
      for (const item of result.aiInstructions.individual) {
        console.log(`    🔴 ${item.path}: ${formatNumber(item.used)} / ${formatNumber(item.limit)}`);
      }
    }
  }

  // Oversized entries
  const hasOversized =
    result.entries.oversized.length > 0 ||
    result.triggers.oversizedConditions.length > 0 ||
    result.triggers.oversizedEffects.length > 0 ||
    result.triggers.tooManyConditions.length > 0 ||
    result.triggers.tooManyEffects.length > 0 ||
    result.triggers.oversizedTriggers.length > 0 ||
    result.slides.oversized.length > 0 ||
    result.areas.oversized.length > 0 ||
    result.gameModes.oversizedFields.length > 0 ||
    result.imagePrompts.oversized.length > 0 ||
    (result.imagePrompts.total !== null && result.imagePrompts.total.used > result.imagePrompts.total.limit) ||
    result.settingsEntries.oversized.length > 0;

  if (hasOversized) {
    console.log('\n⚠️  LIMIT VIOLATIONS');
    console.log('─'.repeat(50));

    for (const item of result.entries.oversized) {
      console.log(`  🔴 ${item.path}`);
      console.log(`     ${formatNumber(item.used)} / ${formatNumber(item.limit)} ${item.type === 'count' ? 'items' : 'chars'}`);
    }

    for (const item of result.triggers.oversizedTriggers) {
      console.log(`  🔴 ${item.path}: trigger too large`);
      console.log(`     ${formatNumber(item.used)} / ${formatNumber(item.limit)} chars`);
    }

    for (const item of result.triggers.oversizedConditions) {
      console.log(`  🔴 ${item.path}`);
      console.log(`     ${formatNumber(item.used)} / ${formatNumber(item.limit)} chars`);
    }

    for (const item of result.triggers.oversizedEffects) {
      console.log(`  🔴 ${item.path}`);
      console.log(`     ${formatNumber(item.used)} / ${formatNumber(item.limit)} chars`);
    }

    for (const item of result.triggers.tooManyConditions) {
      console.log(`  🔴 ${item.path}: too many conditions`);
      console.log(`     ${item.used} / ${item.limit} conditions`);
    }

    for (const item of result.triggers.tooManyEffects) {
      console.log(`  🔴 ${item.path}: too many effects`);
      console.log(`     ${item.used} / ${item.limit} effects`);
    }

    for (const item of result.slides.oversized) {
      console.log(`  🔴 ${item.path}`);
      console.log(`     ${formatNumber(item.used)} / ${formatNumber(item.limit)} chars`);
    }

    for (const item of result.areas.oversized) {
      console.log(`  🔴 ${item.path}`);
      console.log(`     ${formatNumber(item.used)} / ${formatNumber(item.limit)} chars`);
    }

    for (const item of result.gameModes.oversizedFields) {
      console.log(`  🔴 ${item.path}`);
      console.log(`     ${formatNumber(item.used)} / ${formatNumber(item.limit)} chars`);
    }

    for (const item of result.imagePrompts.oversized) {
      console.log(`  🔴 ${item.path}`);
      console.log(`     ${formatNumber(item.used)} / ${formatNumber(item.limit)} chars`);
    }

    if (result.imagePrompts.total !== null && result.imagePrompts.total.used > result.imagePrompts.total.limit) {
      console.log(`  🔴 imagePromptConfiguration: total too large`);
      console.log(`     ${formatNumber(result.imagePrompts.total.used)} / ${formatNumber(result.imagePrompts.total.limit)} chars`);
    }

    for (const item of result.settingsEntries.oversized) {
      console.log(`  🔴 ${item.path}`);
      console.log(`     ${formatNumber(item.used)} / ${formatNumber(item.limit)} chars`);
    }
  }

  // Warnings (90%+ but not over)
  if (result.entries.warnings.length > 0) {
    console.log('\n⚡ APPROACHING LIMITS (90%+)');
    console.log('─'.repeat(50));
    for (const item of result.entries.warnings) {
      console.log(`  🟠 ${item.path}`);
      console.log(`     ${formatNumber(item.used)} / ${formatNumber(item.limit)} chars (${formatPercent(item.used, item.limit)})`);
    }
  }

  // Summary
  console.log('\n' + '═'.repeat(70));
  const totalIssues =
    (result.total.used > result.total.limit ? 1 : 0) +
    Object.values(result.sections).filter((s) => s.used > s.limit).length +
    Object.values(result.fields).filter((f) => f.used > f.limit).length +
    Object.values(result.counts).filter((c) => c.used > c.limit).length +
    result.entries.oversized.length +
    result.triggers.oversizedConditions.length +
    result.triggers.oversizedEffects.length +
    result.triggers.tooManyConditions.length +
    result.triggers.tooManyEffects.length +
    result.triggers.oversizedTriggers.length +
    result.slides.oversized.length +
    result.areas.oversized.length +
    result.gameModes.oversizedFields.length +
    result.imagePrompts.oversized.length +
    (result.imagePrompts.total !== null && result.imagePrompts.total.used > result.imagePrompts.total.limit ? 1 : 0) +
    result.settingsEntries.oversized.length +
    result.aiInstructions.perTask.filter((task) => task.used > task.limit).length +
    result.aiInstructions.individual.length;

  if (totalIssues === 0) {
    console.log('  ✅ All counts within limits');
  } else {
    console.log(`  ❌ ${totalIssues} limit violation${totalIssues > 1 ? 's' : ''} found`);
  }
  console.log('═'.repeat(70));
}

function main() {
  const args = process.argv.slice(2);
  const jsonOutput = args.includes('--json');
  const inputPath = args.find((a) => !a.startsWith('--')) || path.join(__dirname, '../../tabs');

  const fullPath = path.resolve(inputPath);

  if (!fs.existsSync(fullPath)) {
    console.error(`Error: Path not found: ${inputPath}`);
    process.exit(1);
  }

  // Check if input is a directory
  const stats = fs.statSync(fullPath);
  let config;
  let displayPath = inputPath;

  if (stats.isDirectory()) {
    // Merge all JSON files in directory
    const jsonFiles = fs.readdirSync(fullPath)
      .filter(f => f.endsWith('.json'))
      .sort()
      .map(f => path.join(fullPath, f));

    if (jsonFiles.length === 0) {
      console.error(`Error: No JSON files found in ${inputPath}`);
      process.exit(1);
    }

    config = {};
    for (const file of jsonFiles) {
      try {
        const content = fs.readFileSync(file, 'utf-8');
        const parsed = JSON.parse(content);
        Object.assign(config, parsed);
      } catch (err) {
        console.error(`Error reading ${path.basename(file)}: ${err.message}`);
        process.exit(1);
      }
    }
    displayPath = `${inputPath} (${jsonFiles.length} files)`;
  } else {
    // Single file
    try {
      const content = fs.readFileSync(fullPath, 'utf-8');
      config = JSON.parse(content);
    } catch (err) {
      console.error(`Error reading ${inputPath}: ${err.message}`);
      process.exit(1);
    }
  }

  const result = analyzeConfig(config);

  if (jsonOutput) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    printReport(result, displayPath);
  }

  // Exit with error code if over limits
  const hasViolations =
    result.total.used > result.total.limit ||
    Object.values(result.sections).some((s) => s.used > s.limit) ||
    Object.values(result.fields).some((f) => f.used > f.limit) ||
    Object.values(result.counts).some((c) => c.used > c.limit) ||
    result.entries.oversized.length > 0 ||
    result.triggers.oversizedConditions.length > 0 ||
    result.triggers.oversizedEffects.length > 0 ||
    result.triggers.tooManyConditions.length > 0 ||
    result.triggers.tooManyEffects.length > 0 ||
    result.triggers.oversizedTriggers.length > 0 ||
    result.slides.oversized.length > 0 ||
    result.areas.oversized.length > 0 ||
    result.gameModes.oversizedFields.length > 0 ||
    result.imagePrompts.oversized.length > 0 ||
    (result.imagePrompts.total !== null && result.imagePrompts.total.used > result.imagePrompts.total.limit) ||
    result.settingsEntries.oversized.length > 0 ||
    result.aiInstructions.perTask.some((task) => task.used > task.limit) ||
    result.aiInstructions.individual.length > 0;

  process.exit(hasViolations ? 1 : 0);
}

main();
