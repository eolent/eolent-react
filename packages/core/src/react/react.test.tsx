// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createAccess, createStaticAuthSession, createTenantContext } from "../index.ts";
import {
  Allowed,
  AccessProvider,
  AuthProvider,
  MissingProviderError,
  useAuthUser,
  TenantProvider,
  useFeature,
  usePermission,
  useTenantId,
} from "./index.tsx";

afterEach(cleanup);

const access = createAccess({
  tenantId: "t1",
  permissions: ["Widgets.Widgets.Read"],
  features: { "Widgets.Export": true, "Widgets.Limit": 5 },
});

function Probe(): React.ReactNode {
  const read = usePermission("Widgets.Widgets.Read");
  const create = usePermission("Widgets.Widgets.Create");
  const limit = useFeature("Widgets.Limit");
  return <p>{`${String(read)} ${String(create)} ${String(limit)}`}</p>;
}

describe("access hooks", () => {
  it("answer from the provided access", () => {
    render(
      <AccessProvider access={access}>
        <Probe />
      </AccessProvider>,
    );
    expect(screen.getByText("true false 5")).toBeTruthy();
  });

  it("answer no while there is no access", () => {
    render(
      <AccessProvider access={null}>
        <Probe />
      </AccessProvider>,
    );
    expect(screen.getByText("false false undefined")).toBeTruthy();
  });

  it("fail loudly without a provider", () => {
    const error = console.error;
    console.error = () => undefined;
    try {
      expect(() => render(<Probe />)).toThrow(MissingProviderError);
    } finally {
      console.error = error;
    }
  });

  it("Allowed renders children or the fallback", () => {
    render(
      <AccessProvider access={access}>
        <Allowed permission="Widgets.Widgets.Read" feature="Widgets.Export">
          yes
        </Allowed>
        <Allowed permission="Widgets.Widgets.Create" fallback="no">
          hidden
        </Allowed>
      </AccessProvider>,
    );
    expect(screen.getByText(/yes/)).toBeTruthy();
    expect(screen.queryByText("hidden")).toBeNull();
    expect(screen.getByText(/no/)).toBeTruthy();
  });

  it("Allowed with no requirement fails closed, with and without access", () => {
    render(
      <AccessProvider access={access}>
        <Allowed fallback="closed">open</Allowed>
      </AccessProvider>,
    );
    expect(screen.getByText("closed")).toBeTruthy();
    expect(screen.queryByText(/open/)).toBeNull();
    cleanup();
    render(
      <AccessProvider access={null}>
        <Allowed permission="Widgets.Widgets.Read" fallback="nobody">
          open
        </Allowed>
      </AccessProvider>,
    );
    expect(screen.getByText("nobody")).toBeTruthy();
  });
});

describe("tenant hook", () => {
  it("re-renders when the tenant changes", () => {
    const tenant = createTenantContext("a");
    let renders = 0;
    function Show(): React.ReactNode {
      renders += 1;
      return <p>{`tenant ${useTenantId() ?? "none"}`}</p>;
    }
    render(
      <TenantProvider tenant={tenant}>
        <Show />
      </TenantProvider>,
    );
    expect(screen.getByText("tenant a")).toBeTruthy();
    const before = renders;
    act(() => {
      tenant.set("a");
    });
    expect(renders).toBe(before);
    act(() => {
      tenant.set("b");
    });
    expect(screen.getByText("tenant b")).toBeTruthy();
    act(() => {
      tenant.set(undefined);
    });
    expect(screen.getByText("tenant none")).toBeTruthy();
  });
});

describe("auth hook", () => {
  it("shows the user and follows sign-out", async () => {
    const session = createStaticAuthSession("t", { subject: "u1", name: "Una" });
    function Who(): React.ReactNode {
      return <p>{`user ${useAuthUser()?.name ?? "nobody"}`}</p>;
    }
    render(
      <AuthProvider session={session}>
        <Who />
      </AuthProvider>,
    );
    expect(screen.getByText("user Una")).toBeTruthy();
    await act(async () => {
      await session.signOut();
    });
    expect(screen.getByText("user nobody")).toBeTruthy();
  });
});
