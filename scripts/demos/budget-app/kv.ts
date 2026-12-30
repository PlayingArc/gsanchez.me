// The demo's stand-in for expo-sqlite/kv-store: the phone's saved settings, forgotten on reload.
// It starts in light mode, whatever the visitor's computer uses, so it matches its picture.
const held = new Map<string, string>([["mor:appearance", "light"]]);

const Storage = {
  getItemSync: (key: string) => held.get(key) ?? null,
  setItemSync: (key: string, value: string) => void held.set(key, value),
  removeItemSync: (key: string) => void held.delete(key),
  getItem: async (key: string) => held.get(key) ?? null,
  setItem: async (key: string, value: string) => void held.set(key, value),
  removeItem: async (key: string) => void held.delete(key),
};
export default Storage;
