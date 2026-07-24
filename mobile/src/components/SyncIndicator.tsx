import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { useEffect, useRef } from "react";

import { theme } from "../theme/tokens";
import type { MqttConnectionState } from "../types";

type SyncIndicatorProps = {
  state: MqttConnectionState;
};

const stateLabels: Record<MqttConnectionState, string> = {
  connecting: "Conectando MQTT",
  connected: "ESP32/MQTT activo",
  reconnecting: "Reconectando",
  offline: "Sin conexion",
  error: "Error MQTT",
};

export function SyncIndicator({ state }: SyncIndicatorProps) {
  const progress = useRef(new Animated.Value(0)).current;
  const isActive = state === "connecting" || state === "reconnecting";

  useEffect(() => {
    if (!isActive) {
      progress.stopAnimation();
      progress.setValue(state === "connected" ? 1 : 0);
      return;
    }

    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 900,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: false,
      }),
    );

    progress.setValue(0);
    loop.start();

    return () => loop.stop();
  }, [isActive, progress, state]);

  const width = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ["18%", "100%"],
  });

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <View style={[styles.dot, state === "connected" && styles.dotOk]} />
        <Text style={styles.label}>{stateLabels[state]}</Text>
      </View>
      <View style={styles.track}>
        <Animated.View style={[styles.aguayoStripe, { width }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderColor: theme.colors.subtleLine,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    gap: theme.spacing.sm,
    padding: theme.spacing.md,
  },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: theme.spacing.sm,
  },
  dot: {
    backgroundColor: theme.colors.warning,
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  dotOk: {
    backgroundColor: theme.colors.ok,
  },
  label: {
    color: theme.colors.ink,
    fontFamily: theme.fonts.body,
    fontSize: 14,
    fontWeight: "700",
  },
  track: {
    backgroundColor: theme.colors.paper,
    borderColor: theme.colors.subtleLine,
    borderRadius: 4,
    borderWidth: 1,
    height: 10,
    overflow: "hidden",
  },
  aguayoStripe: {
    backgroundColor: theme.colors.stress,
    height: "100%",
  },
});
