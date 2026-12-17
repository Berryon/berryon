import { demo as en } from "../../locales/en/demo";
import { demo as zhCN } from "../../locales/zh-CN/demo";

export function demoCopy(zh: boolean): typeof en {
  return zh ? zhCN : en;
}
