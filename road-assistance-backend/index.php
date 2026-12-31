<?php
header('Content-Type: application/json');
echo json_encode([
    'ok' => true,
    'service' => 'roadrelief-backend',
    'status' => 'running',
]);
