import { server } from "../server.js";
export default (req, res) => server.emit("request", req, res);
