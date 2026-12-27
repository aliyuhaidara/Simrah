// v1.59 Chef Simrah (src/chef.js). v2.33: open to everyone, men included; an administrator can switch it off for anyone.
//   GET    /api/chef                        what is written, asked-for dishes, favourites, counts
//   GET    /api/chef/search?q=              dishes matching a search
//   GET    /api/chef/recipe/:id?lang=en|ha  the recipe (written by the AI the first time, then shared)
//   POST   /api/chef/request                { dish } a dish that isn't in the library
//   POST   /api/chef/pantry                 { have } what can I cook with what I have
//   POST   /api/chef/ask                    { q, dish?, history? } Ask Chef Simrah
//   POST   /api/chef/favourite              { dish, on }
//   GET    /api/chef/cooked · POST { dish, stars, note } · DELETE /api/chef/cooked/:id   the cooking journal
//   GET    /api/chef/shopping · POST { items } · PATCH /api/chef/shopping/:id { done } · POST /api/chef/shopping/clear { all }
//   GET    /api/chef/plan · PUT { day, meal, dish } · POST /api/chef/plan/auto { cuisines, keep } · POST /api/chef/plan/clear
//   POST   /api/chef/plan/shopping          the week's ingredients onto the shopping list
//   DELETE /api/admin/chef/recipe/:id       an administrator has a recipe written again
import { aiEnabled } from "../config.js";
import { featureOn } from "../control.js";
import { HttpError, readJson } from "../http.js";
import { assertCanAsk } from "../plans.js";
import * as quota from "../quota.js";
import {
  addShopping, askChef, autoPlan, clearPlan, clearShopping, cooked, forgetRecipe, getRecipe, kitchen, noteCooked, pantry, planShopping,
  recipeExists, removeCooked, requestDish, searchDishes, setFavourite, setPlanSlot, shopping, updateShopping, weekPlan,
} from "../chef.js";
import { CHEF_LANGS } from "../chef.js";

export function registerChef(router, { requireUser, requireAdmin, adminLog, assertBudget }) {
  const chefUser = (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("chef", user)) throw new HttpError(403, "Chef Simrah isn't open to you at the moment.");
    return user;
  };
  const beforeAi = (user) => { if (!aiEnabled()) throw new HttpError(409, "The AI is off, so Chef Simrah can't write new recipes right now."); assertCanAsk(user); assertBudget(); };

  router.get("/api/chef", (ctx) => { const user = chefUser(ctx); return { ai: aiEnabled(), ...kitchen(user.id) }; });
  router.get("/api/chef/search", (ctx) => { chefUser(ctx); return { dishes: searchDishes(ctx.url.searchParams.get("q") || "") }; });
  router.get("/api/chef/recipe/:id", async (ctx) => {
    const user = chefUser(ctx);
    const lang = CHEF_LANGS.includes(ctx.url.searchParams.get("lang")) ? ctx.url.searchParams.get("lang") : "en";
    if (!recipeExists(ctx.params.id, lang) && aiEnabled()) beforeAi(user);
    const r = await getRecipe(user, ctx.params.id, lang, { ai: aiEnabled() });
    if (r.fresh) quota.noteAsk(user.id);
    return { ...r, langs: CHEF_LANGS.filter((l) => recipeExists(r.dish.id, l)) };
  });
  router.post("/api/chef/request", async (ctx) => {
    const user = chefUser(ctx);
    const b = await readJson(ctx.req);
    const hits = searchDishes(b.dish || "", 1);
    if (hits.length && !b.force) return { dish: hits[0], existed: true };
    beforeAi(user);
    return requestDish(user, b.dish);
  });
  router.post("/api/chef/pantry", async (ctx) => {
    const user = chefUser(ctx);
    const b = await readJson(ctx.req);
    const ai = aiEnabled();
    if (ai) beforeAi(user);
    const r = await pantry(user, b.have, { ai });
    if (r.ai) quota.noteAsk(user.id);
    return r;
  });
  router.post("/api/chef/ask", async (ctx) => {
    const user = chefUser(ctx);
    const b = await readJson(ctx.req);
    beforeAi(user);
    const r = await askChef(user, { q: b.q, dishId: b.dish, history: b.history });
    quota.noteAsk(user.id);
    return r;
  });
  router.post("/api/chef/favourite", async (ctx) => { const user = chefUser(ctx); const b = await readJson(ctx.req); return { favourites: setFavourite(user.id, String(b.dish || ""), !!b.on) }; });

  router.get("/api/chef/cooked", (ctx) => ({ cooked: cooked(chefUser(ctx).id) }));
  router.post("/api/chef/cooked", async (ctx) => { const user = chefUser(ctx); const b = await readJson(ctx.req); return { cooked: noteCooked(user.id, { dishId: String(b.dish || ""), stars: b.stars, note: b.note, at: ctx.doneAt }) }; });
  router.delete("/api/chef/cooked/:id", (ctx) => ({ cooked: removeCooked(chefUser(ctx).id, ctx.params.id) }));

  router.get("/api/chef/shopping", (ctx) => ({ list: shopping(chefUser(ctx).id) }));
  router.post("/api/chef/shopping", async (ctx) => { const user = chefUser(ctx); const b = await readJson(ctx.req); return { list: addShopping(user.id, b.items) }; });
  router.patch("/api/chef/shopping/:id", async (ctx) => { const user = chefUser(ctx); const b = await readJson(ctx.req); return { list: updateShopping(user.id, ctx.params.id, b) }; });
  router.post("/api/chef/shopping/clear", async (ctx) => { const user = chefUser(ctx); const b = await readJson(ctx.req); return { list: clearShopping(user.id, { all: !!b.all }) }; });

  router.get("/api/chef/plan", (ctx) => ({ days: weekPlan(chefUser(ctx).id) }));
  router.put("/api/chef/plan", async (ctx) => { const user = chefUser(ctx); const b = await readJson(ctx.req); return { days: setPlanSlot(user.id, b.day, String(b.meal || ""), b.dish ? String(b.dish) : "") }; });
  router.post("/api/chef/plan/auto", async (ctx) => { const user = chefUser(ctx); const b = await readJson(ctx.req); return { days: autoPlan(user.id, { cuisines: b.cuisines, keep: b.keep !== false }) }; });
  router.post("/api/chef/plan/clear", (ctx) => ({ days: clearPlan(chefUser(ctx).id) }));
  router.post("/api/chef/plan/shopping", (ctx) => planShopping(chefUser(ctx).id));

  router.delete("/api/admin/chef/recipe/:id", (ctx) => {
    const admin = requireAdmin(ctx);
    const n = forgetRecipe(ctx.params.id);
    adminLog(admin, "chef-recipe-rewrite", ctx.params.id, `${n} cop${n === 1 ? "y" : "ies"} removed`);
    return { removed: n };
  });
}
