"use client";
import { useEffect, useState } from "react";
import { Layers, ShieldCheck, AlertTriangle } from "lucide-react";

const VERIFIER_KEY = "thawtrace_pkce_verifier";
const STATE_KEY = "thawtrace_pkce_state";
const TOKEN_KEY = "thawtrace_cognito_token";

export default function AuthCallbackPage() {
  const [status, setStatus] = useState<"working" | "ok" | "error">("working");
  const [message, setMessage] = useState(
    "Completing Cognito PKCE authorization-code exchange…",
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const err = params.get("error");
        const errDesc = params.get("error_description");
        if (err) {
          throw new Error(errDesc || err);
        }

        const code = params.get("code");
        const state = params.get("state");
        const expectedState = sessionStorage.getItem(STATE_KEY);
        const verifier = sessionStorage.getItem(VERIFIER_KEY);

        if (!code || !state) {
          throw new Error("Missing authorization code or state parameter.");
        }
        if (!expectedState || state !== expectedState) {
          throw new Error("OAuth state mismatch. Please retry sign-in.");
        }
        if (!verifier) {
          throw new Error("Missing PKCE code verifier in this browser session.");
        }

        const cfgRes = await fetch("/api/aws/auth-config", {
          cache: "no-store",
        });
        const cfg = (await cfgRes.json()) as {
          enabled: boolean;
          domain: string;
          clientId: string;
          redirectUri: string;
        };
        if (!cfg.enabled) {
          throw new Error("Cognito OAuth configuration is not enabled on server.");
        }

        const body = new URLSearchParams({
          grant_type: "authorization_code",
          client_id: cfg.clientId,
          code,
          redirect_uri: cfg.redirectUri,
          code_verifier: verifier,
        });

        const tokenRes = await fetch(`${cfg.domain}/oauth2/token`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: body.toString(),
        });
        const tokenPayload = (await tokenRes.json()) as {
          access_token?: string;
          error?: string;
          error_description?: string;
        };

        if (!tokenRes.ok || !tokenPayload.access_token) {
          throw new Error(
            tokenPayload.error_description ||
              tokenPayload.error ||
              `Token exchange failed (HTTP ${tokenRes.status})`,
          );
        }

        sessionStorage.removeItem(VERIFIER_KEY);
        sessionStorage.removeItem(STATE_KEY);
        sessionStorage.setItem(TOKEN_KEY, tokenPayload.access_token);

        if (!active) return;
        setStatus("ok");
        setMessage("Signed in via Cognito PKCE. Returning to THAWTRACE…");
        setTimeout(() => {
          window.location.replace("/app/settings");
        }, 450);
      } catch (e) {
        if (!active) return;
        setStatus("error");
        setMessage(
          e instanceof Error ? e.message : "Cognito sign-in failed.",
        );
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="mx-auto max-w-lg px-6 py-16">
      <section className="pad">
        <h2 className="flex items-center gap-2">
          <Layers size={18} />
          THAWTRACE · Cognito Authentication
        </h2>
        <p className="flex items-center gap-2">
          {status === "error" ? (
            <AlertTriangle size={18} style={{ color: "var(--red)" }} />
          ) : (
            <ShieldCheck size={18} style={{ color: "var(--blue)" }} />
          )}
          {message}
        </p>
        <div className="tools">
          <a className="btn" href="/app/settings">
            Return to Settings
          </a>
          <a className="btn" href="/app">
            Open Console
          </a>
        </div>
      </section>
    </main>
  );
}
