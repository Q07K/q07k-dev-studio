use crate::advisor::app_server;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::Path;

// Only the fields displayed by Studio may leave the CLI session.
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Window {
    used_percent: f64,
    window_duration_mins: Option<u64>,
    resets_at: Option<u64>,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Bucket {
    limit_id: Option<String>,
    limit_name: Option<String>,
    primary: Option<Window>,
    secondary: Option<Window>,
}

#[derive(Serialize)]
pub struct Limits {
    plan: Option<String>,
    allowed: Option<bool>,
    buckets: Vec<Bucket>,
}

fn parse(result: &Value, plan: Option<String>) -> Result<Limits, String> {
    let main = &result["rateLimits"];
    let mut buckets = Vec::new();
    let mut plan = main["planType"].as_str().map(str::to_owned).or(plan);
    if let Some(map) = result["rateLimitsByLimitId"].as_object() {
        for (id, data) in map {
            if let Ok(mut bucket) = serde_json::from_value::<Bucket>(data.clone()) {
                bucket.limit_id = Some(id.clone());
                if plan.is_none() {
                    plan = data["planType"].as_str().map(str::to_owned);
                }
                buckets.push(bucket);
            }
        }
    }
    let id = main["limitId"].as_str().unwrap_or("codex");
    if !buckets.iter().any(|b| b.limit_id.as_deref() == Some(id)) {
        if let Ok(mut bucket) = serde_json::from_value::<Bucket>(main.clone()) {
            bucket.limit_id = Some(id.to_owned());
            buckets.push(bucket);
        }
    }
    buckets.sort_by_key(|b| b.limit_id.as_deref() != Some("codex"));
    if buckets.is_empty() {
        return Err("한도 정보가 없습니다. Codex CLI 버전을 확인하세요.".into());
    }
    Ok(Limits {
        plan,
        allowed: result["ordinaryUsageAllowed"].as_bool(),
        buckets,
    })
}

pub fn read(exe: &Path) -> Result<Limits, String> {
    let mut plan = None;
    app_server(
        exe,
        false,
        20,
        || false,
        |ev, write, _| {
            match ev["id"].as_u64() {
                Some(1) => {
                    write(json!({"id":2,"method":"account/read","params":{"refreshToken":false}}))?
                }
                Some(2) => {
                    let account = &ev["result"]["account"];
                    match account["type"].as_str() {
                        Some("chatgpt") => plan = account["planType"].as_str().map(str::to_owned),
                        None => {
                            return Err("설정의 Codex CLI에서 ChatGPT 계정으로 로그인하세요.".into())
                        }
                        _ => {
                            return Err(
                                "현재 인증 방식에서는 ChatGPT 구독 한도를 조회할 수 없습니다."
                                    .into(),
                            )
                        }
                    }
                    write(json!({"id":3,"method":"account/rateLimits/read"}))?;
                }
                Some(3) => return parse(&ev["result"], plan.take()).map(Some),
                _ => {}
            }
            Ok(None)
        },
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn forwards_only_display_fields_and_prefers_multi_bucket() {
        let result = json!({"accountId":"private","ordinaryUsageAllowed":false,
            "rateLimits":{"planType":"pro","primary":{"usedPercent":3}},
            "rateLimitsByLimitId":{"codex":{"primary":{"usedPercent":75,"resetsAt":123,"windowDurationMins":300},"extra":"private"},
            "other":{"secondary":{"usedPercent":15}}}});
        let limits = parse(&result, None).unwrap();
        assert_eq!(limits.plan.as_deref(), Some("pro"));
        assert_eq!(limits.allowed, Some(false));
        assert_eq!(limits.buckets.len(), 2);
        assert_eq!(
            limits.buckets[0].primary.as_ref().unwrap().used_percent,
            75.0
        );
        assert!(!serde_json::to_string(&limits).unwrap().contains("private"));
    }
    #[test]
    fn legacy_and_missing_limits() {
        let limits = parse(
            &json!({"rateLimits":{"primary":{"usedPercent":0}}}),
            Some("plus".into()),
        )
        .unwrap();
        assert_eq!(limits.plan.as_deref(), Some("plus"));
        assert_eq!(limits.buckets.len(), 1);
        assert!(limits.buckets[0].secondary.is_none());
        assert!(parse(&json!({}), None).is_err());
    }
    #[test]
    #[ignore = "reads current Codex account limits without starting a turn"]
    fn installed_limits() {
        let result = read(Path::new("codex.exe")).unwrap();
        assert!(result
            .buckets
            .iter()
            .any(|b| b.primary.is_some() || b.secondary.is_some()));
        println!(
            "Plan returned: {}, buckets: {}",
            result.plan.is_some(),
            result.buckets.len()
        );
    }
}
