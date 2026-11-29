import { app } from "./app.js";
import { startScheduler } from "./features/Automations/engine/index.js";

const PORT = process.env.PORT || 3000;

// Motor de automatizaciones: despierta las esperas vencidas y las avanza.
startScheduler();

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
