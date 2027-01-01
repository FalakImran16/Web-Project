<?php
declare(strict_types=1);

header("Content-Type: application/json; charset=utf-8");

// Match CORS/credentials behavior with user/config/db.php (no DB dependency needed for triage).
$origin = rtrim(trim((string)($_SERVER['HTTP_ORIGIN'] ?? '')), '/');
if ($origin !== '') {
    $defaultAllowed = [
        'https://web-project-road-assistance-fronten.vercel.app',
    ];
    $allowedEnv = array_map(
        static fn(string $v): string => rtrim(trim($v), '/'),
        array_filter(explode(',', (string)(getenv('CORS_ALLOWED_ORIGINS') ?: '')))
    );
    $allowedOrigins = array_values(array_unique(array_merge($defaultAllowed, $allowedEnv)));
    $isLocalOrigin = (bool)preg_match('#^https?://(localhost|127\.0\.0\.1)(:\d+)?$#i', $origin);

    if ($isLocalOrigin || in_array($origin, $allowedOrigins, true)) {
        header("Access-Control-Allow-Origin: " . $origin);
        header("Vary: Origin");
        header("Access-Control-Allow-Credentials: true");
    } else {
        header("Access-Control-Allow-Origin: *");
    }
} else {
    header("Access-Control-Allow-Origin: *");
}

header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
header("Access-Control-Allow-Methods: GET, POST, PATCH, PUT, DELETE, OPTIONS");

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    echo json_encode(["ok" => false, "error" => "Method not allowed"]);
    exit;
}

$raw = file_get_contents("php://input");
$data = json_decode((string)$raw, true);
if (!is_array($data)) {
    $data = $_POST;
}

$description = trim((string)($data["description"] ?? ""));
$vehicleType = trim((string)($data["vehicle_type"] ?? $data["vehicleType"] ?? "Car"));
if ($vehicleType === "") {
    $vehicleType = "Car";
}

if ($description === "" || mb_strlen($description) < 3) {
    http_response_code(400);
    echo json_encode([
        "ok" => false,
        "error" => "Please describe what happened with your vehicle (at least 3 characters)."
    ]);
    exit;
}

const RR_TRIAGE_CATEGORIES = ["Engine", "Tire", "Battery", "Fuel", "Brake", "Electrical", "Lockout", "Other"];
const RR_TRIAGE_SEVERITIES = ["Low", "Medium", "Emergency"];

function rr_triage_contains_any(string $text, array $keywords): bool
{
    foreach ($keywords as $kw) {
        if ($kw !== '' && strpos($text, $kw) !== false) {
            return true;
        }
    }
    return false;
}

function rr_triage_fallback(string $description, string $vehicleType): array
{
    $text = strtolower($description);
    $isBike = rr_triage_contains_any(strtolower($vehicleType . ' ' . $description), ['bike', 'motorcycle', 'scooter', 'honda 125', 'cd70', 'chain']);

    $emergencySignals = [
        'brake fail', 'brakes fail', 'brake failed', 'brakes failed', 'no brake', 'no brakes',
        'motorway', 'highway', 'm-2', 'm2', 'ring road', 'expressway',
        'fire', 'flame', 'flames', 'burning', 'smoke', 'sparks', 'sparking',
        'accident', 'crash', 'collision', 'fuel leak', 'petrol leak', 'gas leak',
        'steering lock', 'wheel came off', 'tyre burst', 'tire burst', 'blowout',
        'night', 'dark road', 'unsafe', 'deserted', 'stranded alone'
    ];
    $hasEmergencySignal = rr_triage_contains_any($text, $emergencySignals);

    // Default result
    $category = "Other";
    $severity = "Medium";
    $confidence = 0.68;
    $estimatedCost = $isBike ? "PKR 600 - 2,000" : "PKR 1,500 - 4,000";
    $reason = "General roadside inspection is recommended to pinpoint the exact fault safely.";
    $tips = [
        "Turn on your hazard lights and move as far off the active lane as safely possible.",
        "Stay inside your locked vehicle if you are on a busy road, and share your live location with a trusted contact.",
        "Wait for the verified RoadRelief mechanic and keep your SOS / recording toggle ready."
    ];

    if (rr_triage_contains_any($text, ['brake', 'brakes', 'stopping', 'pedal went', 'abs', 'disc', 'brake oil', 'brake fluid'])) {
        $category = "Brake";
        $severity = "Emergency";
        $confidence = 0.94;
        $estimatedCost = $isBike ? "PKR 800 - 2,500" : "PKR 2,500 - 7,500";
        $reason = "Brake failure or reduced stopping power is a critical safety hazard requiring immediate immobilization.";
        $tips = [
            "Do NOT continue driving — ease off the accelerator, downshift gently, and pull onto the shoulder using the handbrake carefully.",
            "Switch on hazard lights immediately and place a warning triangle or stand well behind the guardrail away from traffic.",
            "If on a motorway or unsafe area, call Motorway Police (130) or Rescue (1122) while waiting for the verified mechanic."
        ];
    } elseif (rr_triage_contains_any($text, ['tyre', 'tire', 'puncture', 'flat', 'wheel', 'rim', 'air leak', 'blowout', 'burst', 'chain'])) {
        $category = "Tire";
        $isBurst = rr_triage_contains_any($text, ['burst', 'blowout', 'shredded', 'rim']);
        $severity = ($hasEmergencySignal || $isBurst) ? "Emergency" : "Low";
        $confidence = 0.91;
        $estimatedCost = $isBike ? "PKR 300 - 1,200" : "PKR 500 - 2,500";
        $reason = $isBurst
            ? "A tire blowout or rim damage makes the vehicle unsafe to drive and needs urgent roadside replacement."
            : "Tire puncture or low pressure detected; roadside repair or spare wheel fitment is recommended.";
        $tips = [
            "Slow down gradually without slamming the brakes and park on a flat, firm surface away from moving traffic.",
            "Turn on hazard lights and avoid kneeling on the traffic-facing side of the vehicle.",
            "Keep doors locked while waiting and verify the RoadRelief mechanic's ID before opening your trunk."
        ];
    } elseif (rr_triage_contains_any($text, ['battery', 'dead battery', 'jump start', 'jumpstart', "won't start", 'wont start', 'not starting', 'self start', 'clicking', 'crank', 'weak battery'])) {
        $category = "Battery";
        $severity = $hasEmergencySignal ? "Emergency" : "Low";
        $confidence = 0.89;
        $estimatedCost = $isBike ? "PKR 500 - 1,800" : "PKR 1,200 - 3,500";
        $reason = "Starting failure or clicking sounds strongly indicate a drained or faulty battery or starter connection.";
        $tips = [
            "Switch off headlights, AC, and infotainment immediately to conserve any remaining battery power.",
            "Keep your hazard lights on if parked near traffic and remain inside with doors locked until help arrives.",
            "Do not attempt jump-starting with damaged cables or reversed polarity — let the verified mechanic inspect the terminals."
        ];
    } elseif (rr_triage_contains_any($text, ['petrol', 'fuel', 'diesel', 'gas', 'empty tank', 'out of gas', 'out of fuel', 'ran out', 'cng', 'fuel leak'])) {
        $category = "Fuel";
        $isLeak = rr_triage_contains_any($text, ['leak', 'smell petrol', 'smell fuel', 'gas smell']);
        $severity = ($hasEmergencySignal || $isLeak) ? "Emergency" : "Low";
        $confidence = 0.90;
        $estimatedCost = $isBike ? "PKR 500 - 1,500" : "PKR 1,500 - 4,000";
        $reason = $isLeak
            ? "A suspected fuel leak poses a fire risk and must be treated as an urgent roadside emergency."
            : "Fuel depletion detected; safe emergency fuel delivery or tank inspection is recommended.";
        $tips = $isLeak ? [
            "Turn off the engine immediately, do not smoke or use open flames, and step at least 15 meters away from the vehicle.",
            "Alert nearby drivers with hazard lights only if already safe to do so, and call Rescue 1122 if fuel is actively dripping.",
            "Do not restart the car until the verified mechanic checks the fuel lines."
        ] : [
            "Coast gently onto the road shoulder before the engine stalls completely so steering and brakes remain responsive.",
            "Turn on hazard lights and stay inside the locked vehicle while waiting for emergency fuel delivery.",
            "Share your exact live location pin with a trusted contact via the emergency alert feature."
        ];
    } elseif (rr_triage_contains_any($text, ['engine', 'overheat', 'overheating', 'radiator', 'coolant', 'steam', 'temperature', 'smoke', 'oil light', 'knocking', 'stalled', 'belt', 'clutch', 'gear'])) {
        $category = "Engine";
        $isCritical = rr_triage_contains_any($text, ['smoke', 'fire', 'burning', 'steam', 'oil leak', 'seized']);
        $severity = ($hasEmergencySignal || $isCritical) ? "Emergency" : "Medium";
        $confidence = 0.87;
        $estimatedCost = $isBike ? "PKR 1,000 - 3,500" : "PKR 2,500 - 9,000";
        $reason = $isCritical
            ? "Smoke, steam, or overheating can cause engine damage or fire and requires immediate shutdown."
            : "Engine performance or cooling issue detected; avoid pushing the vehicle until inspected.";
        $tips = [
            "Pull over safely and turn the engine OFF immediately — do not keep driving if the temperature gauge is in the red.",
            "Never open a hot radiator cap; pressurized steam can cause severe burns.",
            "If you see smoke or smell burning, exit away from traffic and call Rescue (1122) immediately."
        ];
    } elseif (rr_triage_contains_any($text, ['light', 'headlight', 'indicator', 'fuse', 'wiring', 'short circuit', 'spark', 'horn', 'alternator', 'electrical', 'dashboard'])) {
        $category = "Electrical";
        $isSpark = rr_triage_contains_any($text, ['spark', 'short', 'burn', 'smoke', 'wire melt']);
        $severity = ($hasEmergencySignal || $isSpark) ? "Emergency" : "Medium";
        $confidence = 0.83;
        $estimatedCost = $isBike ? "PKR 500 - 1,800" : "PKR 1,500 - 5,000";
        $reason = $isSpark
            ? "Electrical sparks or burning wire smell indicates a short-circuit hazard."
            : "Electrical fault detected affecting lighting, fuses, or charging system.";
        $tips = [
            "Turn off the ignition and avoid touching exposed wiring or hot fuse boxes.",
            "If driving at night without headlights, pull completely off the road and keep emergency triangles or phone flashlight visible from a safe distance.",
            "Stay inside the locked vehicle or in a well-lit area while waiting for the verified mechanic."
        ];
    } elseif (rr_triage_contains_any($text, ['lock', 'locked', 'key', 'keys inside', 'keyless', 'jammed door', 'lost key', 'lockout'])) {
        $category = "Lockout";
        $severity = $hasEmergencySignal ? "Emergency" : "Low";
        $confidence = 0.92;
        $estimatedCost = $isBike ? "PKR 500 - 1,200" : "PKR 1,200 - 3,500";
        $reason = "Vehicle lockout or key issue detected; non-destructive unlocking assistance is recommended.";
        $tips = [
            "Wait in a well-lit, populated spot near your vehicle rather than standing in the road lane.",
            "Do not force windows or door frames open — that can shatter glass or trigger costly damage.",
            "Have your vehicle ownership details or CNIC ready to verify identity when the mechanic arrives."
        ];
    } elseif ($hasEmergencySignal) {
        $severity = "Emergency";
        $confidence = 0.78;
        $reason = "Your description mentions an urgent or high-risk roadside condition requiring immediate safety precautions.";
    }

    return [
        "ok" => true,
        "category" => $category,
        "severity" => $severity,
        "confidence" => round($confidence, 2),
        "safety_tips" => array_slice($tips, 0, 3),
        "estimated_cost_pkr" => $estimatedCost,
        "recommended_reason" => $reason,
        "source" => "fallback",
    ];
}

function rr_triage_call_gemini(string $description, string $vehicleType): ?array
{
    $apiKey = trim((string)(getenv('GEMINI_API_KEY') ?: ''));
    if ($apiKey === '' || !function_exists('curl_init')) {
        return null;
    }

    $model = trim((string)(getenv('GEMINI_MODEL') ?: 'gemini-2.0-flash'));
    if ($model === '') {
        $model = 'gemini-2.0-flash';
    }
    $url = "https://generativelanguage.googleapis.com/v1beta/models/" . rawurlencode($model) . ":generateContent?key=" . rawurlencode($apiKey);

    $prompt = "You are a roadside breakdown triage and women's roadside safety advisor in Pakistan.\n"
        . "Analyze this breakdown report and reply with STRICT JSON only (no markdown, no explanation).\n"
        . "Vehicle type: {$vehicleType}\n"
        . "User description: {$description}\n\n"
        . "Return exactly these keys:\n"
        . "{\n"
        . "  \"category\": one of [\"Engine\", \"Tire\", \"Battery\", \"Fuel\", \"Brake\", \"Electrical\", \"Lockout\", \"Other\"],\n"
        . "  \"severity\": one of [\"Low\", \"Medium\", \"Emergency\"],\n"
        . "  \"confidence\": number between 0.0 and 1.0,\n"
        . "  \"safety_tips\": array of exactly 3 short, practical safety tips for a stranded driver in Pakistan,\n"
        . "  \"estimated_cost_pkr\": string like \"PKR 1,500 - 3,500\",\n"
        . "  \"recommended_reason\": short 1-sentence reason\n"
        . "}";

    $payload = json_encode([
        "contents" => [
            ["parts" => [["text" => $prompt]]]
        ],
        "generationConfig" => [
            "temperature" => 0.2,
            "responseMimeType" => "application/json",
        ],
    ]);

    $ch = curl_init($url);
    if ($ch === false) {
        return null;
    }

    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => ["Content-Type: application/json"],
        CURLOPT_POSTFIELDS => $payload,
        CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_TIMEOUT => 12,
    ]);

    $response = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlErr = curl_error($ch);
    curl_close($ch);

    if ($response === false || $httpCode !== 200) {
        error_log("AI triage Gemini call failed (HTTP {$httpCode}): {$curlErr}");
        return null;
    }

    $decoded = json_decode((string)$response, true);
    $text = $decoded["candidates"][0]["content"]["parts"][0]["text"] ?? "";
    if (!is_string($text) || trim($text) === "") {
        return null;
    }

    // Strip optional markdown code fences just in case
    $clean = trim($text);
    $clean = preg_replace('/^```(?:json)?\s*|\s*```$/i', '', $clean) ?? $clean;
    $parsed = json_decode($clean, true);
    if (!is_array($parsed)) {
        return null;
    }

    $category = trim((string)($parsed["category"] ?? ""));
    $severity = trim((string)($parsed["severity"] ?? ""));
    if (!in_array($category, RR_TRIAGE_CATEGORIES, true)) {
        $category = "Other";
    }
    if (!in_array($severity, RR_TRIAGE_SEVERITIES, true)) {
        $severity = "Medium";
    }

    $confidence = isset($parsed["confidence"]) ? (float)$parsed["confidence"] : 0.8;
    $confidence = max(0.0, min(1.0, round($confidence, 2)));

    $tipsRaw = $parsed["safety_tips"] ?? [];
    $tips = [];
    if (is_array($tipsRaw)) {
        foreach ($tipsRaw as $t) {
            $tStr = trim((string)$t);
            if ($tStr !== "") {
                $tips[] = $tStr;
            }
        }
    }
    if (count($tips) < 3) {
        return null;
    }

    $estimatedCost = trim((string)($parsed["estimated_cost_pkr"] ?? ""));
    $reason = trim((string)($parsed["recommended_reason"] ?? ""));
    if ($estimatedCost === "" || $reason === "") {
        return null;
    }

    return [
        "ok" => true,
        "category" => $category,
        "severity" => $severity,
        "confidence" => $confidence,
        "safety_tips" => array_slice($tips, 0, 3),
        "estimated_cost_pkr" => $estimatedCost,
        "recommended_reason" => $reason,
        "source" => "ai",
    ];
}

$result = rr_triage_call_gemini($description, $vehicleType);
if ($result === null) {
    $result = rr_triage_fallback($description, $vehicleType);
}

echo json_encode($result, JSON_UNESCAPED_UNICODE);
