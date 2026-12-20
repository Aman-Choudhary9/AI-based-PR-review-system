import { app } from "./app.js";
import { connect } from "./db.js";
await connect();
app.listen(3000, () => console.log("API ready on 3000"));
