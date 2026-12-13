import Growth from "./growth/Growth.vue";
import { createApp } from "vue";
import App from "./App.vue";
createApp(
  ["#classic", "#organic", "#island", "#axis", "#river"].includes(location.hash)
    ? App
    : Growth,
).mount("#app");
