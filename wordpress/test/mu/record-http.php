<?php
// Test only: records outgoing requests (the GitHub rebuild signal) instead of sending them.
add_filter('pre_http_request', function ($pre, $args, $url) {
    $log = get_option('owen_test_requests', []);
    $log[] = ['url' => $url, 'body' => $args['body'] ?? ''];
    update_option('owen_test_requests', $log);
    return ['headers' => [], 'body' => '', 'response' => ['code' => 204, 'message' => 'No Content'], 'cookies' => []];
}, 10, 3);
add_action('rest_api_init', function () {
    register_rest_route('owen-test/v1', '/state', ['methods' => 'GET', 'permission_callback' => '__return_true', 'callback' => fn() => [
        'requests' => get_option('owen_test_requests', []),
        'scheduled' => count(array_filter(_get_cron_array(), fn($hooks) => isset($hooks['owen_rebuild']))),
    ]]);
    register_rest_route('owen-test/v1', '/run-rebuild', ['methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => function () {
        do_action('owen_rebuild');
        return true;
    }]);
});
