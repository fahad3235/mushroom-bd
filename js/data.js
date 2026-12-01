// Mushroom BD — built-in reference data (no DOM, Node-testable).
// Species figures are typical ranges for Bangladesh cultivation; the app
// labels them as such and tells the user to confirm with their spawn supplier.
// Nothing here is a guarantee of yield.
'use strict';

const SEASON_KEYS = ['winter', 'summer', 'cool', 'summer_monsoon'];
// Guide display order: fastest first flush first.
const GUIDE_ORDER = ['paddy_straw', 'white_oyster', 'grey_oyster', 'milky', 'shiitake'];

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SEASON_KEYS, GUIDE_ORDER };
}
