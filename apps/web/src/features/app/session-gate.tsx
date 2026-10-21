import type { ReactNode } from "react";

import { useSession } from "../../client/account.js";
import { SignIn } from "../auth/sign-in.js";
import { Lost } from "./lost.js";

export const SessionGate = ({
  children,
}: {
  readonly children: ReactNode;
}): ReactNode => {
  const session = useSession();

  if (session.isPending) {
    return null;
  }

  if (session.error !== null) {
    return <Lost message={session.error.message} />;
  }

  return session.data === null ? <SignIn /> : children;
};
