import { StatusBar } from "expo-status-bar";

import { QueueScreen } from "./src/screens/QueueScreen";

export default function App() {
  return (
    <>
      <StatusBar style="light" backgroundColor="#0B1420" />
      <QueueScreen />
    </>
  );
}