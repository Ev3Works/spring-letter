// Each entry is one bouquet. The key is the name used in state/current.json and in the "Change bouquet" dropdown.
// count = how many flowers. share = how much of the bouquet that kind takes. size = 1 is normal. All colors are #RRGGBB.
const LILY = { edge: '#FFF3F8', main: '#F7589F', deep: '#C90F5E', spot: '#6E0A30', throat: '#C4D65C' };
const BLUSH = { main: '#F39C9F', deep: '#7A2338' }, CREAM = { main: '#FBE8C4', deep: '#8E6640' };
export const RECIPES = {
  lily: { label: 'Lilies and roses', count: 25, flowers: [{ kind: 'lily', share: 10, colors: LILY }, { kind: 'rose', share: 9, colors: BLUSH }, { kind: 'rose', share: 6, colors: CREAM }], wrap: { light: '#F4A9BE', dark: '#94425F', ribbon: '#FFF0E8' } },
  rose: { label: 'Red roses', count: 30, flowers: [{ kind: 'rose', share: 1, size: 1.02, colors: { main: '#E8263F', deep: '#4E0716' } }], wrap: { light: '#55505C', dark: '#1B1820', ribbon: '#E9D9B8' } },
  tulip: { label: 'Tulips', count: 32, flowers: [{ kind: 'tulip', share: 1, colors: { edge: '#FFE3EC', main: '#F0578A', deep: '#8E1746' } }, { kind: 'tulip', share: 1, colors: { edge: '#FFFDF2', main: '#FFD98A', deep: '#B5762A' } }], wrap: { light: '#FBF0DC', dark: '#B0946C', ribbon: '#F59AB5' } },
  peony: { label: 'Peonies', count: 22, flowers: [{ kind: 'peony', share: 3, size: 0.93, colors: { main: '#FFB3CB', deep: '#A8305F' } }, { kind: 'peony', share: 2, size: 0.93, colors: { main: '#FFF1F0', deep: '#C27C8A' } }], wrap: { light: '#E0EBDA', dark: '#748C6D', ribbon: '#FFFFFF' } },
  sunflower: { label: 'Sunflowers', count: 17, flowers: [{ kind: 'sunflower', share: 4, size: 1.02, colors: { main: '#FFC629', deep: '#C46A08', seedDark: '#2E1A0E', seedLight: '#845220' } }, { kind: 'rose', share: 1, size: 0.9, colors: CREAM }], wrap: { light: '#D9B07C', dark: '#7A5432', ribbon: '#F4E7CF' } },
  daisy: { label: 'Daisies', count: 32, flowers: [{ kind: 'daisy', share: 1, colors: { main: '#FFFFFF', deep: '#C9D2E0', seedDark: '#B5700C', seedLight: '#FFD23C' } }], wrap: { light: '#B4D4F0', dark: '#557BA3', ribbon: '#FFF4C9' } },
};
