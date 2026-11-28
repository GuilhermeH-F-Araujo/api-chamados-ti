const mongoose = require("mongoose");
const env = require("../config/env");
const { semear } = require("./dados-seed");

mongoose
  .connect(env.mongoUri)
  .then(() => semear())
  .then((resultado) => console.log("Seed concluido", resultado))
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
