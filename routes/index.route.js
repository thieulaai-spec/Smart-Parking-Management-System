const cardRoutes = require("./card.route");

module.exports = (app) => {
  app.use("/card", cardRoutes);
};
