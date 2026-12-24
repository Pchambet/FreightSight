import { redirect } from "next/navigation";

/** The articles are the home page now; a link kept from before still finds them. */
export default function SkusPage() {
  redirect("/overview");
}
