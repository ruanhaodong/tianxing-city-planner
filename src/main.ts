import Region from "./region/Region.vue";
import Growth from "./growth/Growth.vue";
import { createApp } from "vue";
import App from "./App.vue";
createApp(
  ["#classic", "#organic", "#island", "#axis", "#river"].includes(location.hash)
    ? App
    : location.hash === "#growth"
      ? Growth
      : Region,
).mount("#app");
