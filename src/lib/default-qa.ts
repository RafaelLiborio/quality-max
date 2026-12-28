import { isQaRoleUser, type QaAzureMember, type QaDeveloper } from "./types";

export interface DefaultQaIdentity {
  name: string;
  email: string;
}

export const DEFAULT_QA_FALLBACK: DefaultQaIdentity = {
  name: "Rafael",
  email: "",
};

interface QaCandidateUser {
  full_name?: string | null;
  email?: string | null;
  job_title?: string | null;
  active?: boolean | null;
  approval_status?: string | null;
}

function norm(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export function findDefaultQaIdentityFromUsers(
  users: QaCandidateUser[]
): DefaultQaIdentity | null {
  if (!Array.isArray(users) || users.length === 0) return null;

  const activeApproved = users.filter((u) => {
    const isActive = u.active !== false;
    const isApproved =
      !u.approval_status || u.approval_status === "approved";
    return isActive && isApproved && Boolean((u.full_name || "").trim());
  });

  const qaUsers = activeApproved.filter((u) =>
    isQaRoleUser({ job_title: u.job_title ?? "" })
  );

  const pickByName = (list: QaCandidateUser[]) =>
    list.find((u) => norm(u.full_name).startsWith("rafael")) ??
    list.find((u) => norm(u.full_name).includes("rafael")) ??
    null;

  const matched = pickByName(qaUsers) ?? pickByName(activeApproved);
  if (!matched) return null;

  return {
    name: (matched.full_name || "").trim(),
    email: (matched.email || "").trim(),
  };
}

export function findDefaultQaIdentityFromMembers(
  azureMembers: QaAzureMember[] = [],
  developers: QaDeveloper[] = []
): DefaultQaIdentity | null {
  const fromAzure =
    azureMembers.find((m) => norm(m.displayName).startsWith("rafael")) ??
    azureMembers.find((m) => norm(m.displayName).includes("rafael")) ??
    null;

  if (fromAzure) {
    return {
      name: (fromAzure.displayName || "").trim(),
      email: (fromAzure.uniqueName || "").trim(),
    };
  }

  const qaDevs = developers.filter((d) =>
    /qa|quality|teste/i.test(d.role || "")
  );
  const fromDev =
    qaDevs.find((d) => norm(d.name).startsWith("rafael")) ??
    qaDevs.find((d) => norm(d.name).includes("rafael")) ??
    developers.find((d) => norm(d.name).startsWith("rafael")) ??
    null;

  if (fromDev) {
    return {
      name: (fromDev.name || "").trim(),
      email: (fromDev.email || "").trim(),
    };
  }

  return null;
}
