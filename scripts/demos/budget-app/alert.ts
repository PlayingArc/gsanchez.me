// React Native's Alert does nothing in a browser, which would leave its questions unanswered.
import type { AlertButton } from "react-native";

export const Alert = {
  alert(title: string, message?: string, buttons: AlertButton[] = []) {
    const go = buttons.find((b) => b.style !== "cancel");
    const stop = buttons.find((b) => b.style === "cancel");
    const text = [title, message].filter(Boolean).join("\n\n");
    if (!go) return window.alert(text);
    (window.confirm(text) ? go : stop)?.onPress?.();
  },
};
