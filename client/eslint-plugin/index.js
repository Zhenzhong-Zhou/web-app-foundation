import noBlindWait from './no-blind-wait.js';
import noEffectInComponent from './no-effect-in-component.js';
import noNumericCorner from './no-numeric-corner.js';
import noPaddedQuantity from './no-padded-quantity.js';
import noSubtitle2 from './no-subtitle2.js';
import noWrittenFontSize from './no-written-font-size.js';

/**
 * The repository's own lint rules (ADR-095, A4), wired in eslint.config.js.
 * Each has an id of its own, never a selector under no-restricted-syntax:
 * ESLint's suppressions file, eslint-suppressions.json, counts a file's
 * cases by rule, so two rules under one id could trade a case fixed for a
 * new one.
 */
export default {
  meta: { name: 'foundation' },
  rules: {
    'no-blind-wait': noBlindWait,
    'no-effect-in-component': noEffectInComponent,
    'no-numeric-corner': noNumericCorner,
    'no-padded-quantity': noPaddedQuantity,
    'no-subtitle2': noSubtitle2,
    'no-written-font-size': noWrittenFontSize,
  },
};
