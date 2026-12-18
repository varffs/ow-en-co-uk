<?php
defined('ABSPATH') || exit;

/*
 * After an edit, ask GitHub to rebuild the site. Saves are gathered up: each one pushes the rebuild two
 * minutes further off, so a burst of edits makes one build. Changes the shop makes itself (marking
 * cushions sold) don't count: the shop asks for its own rebuild.
 */
const OWEN_REBUILD_DELAY = 120;

function owen_schedule_rebuild(): void {
    // Editors only: the shop's own user (marking sold) and anyone else don't trigger builds.
    if (!current_user_can('edit_cushions')) return;
    wp_clear_scheduled_hook('owen_rebuild');
    wp_schedule_single_event(time() + OWEN_REBUILD_DELAY, 'owen_rebuild');
}

add_action('save_post', function (int $id, WP_Post $post) {
    if (wp_is_post_revision($id) || wp_is_post_autosave($id)) return;
    if ($post->post_type === 'cushion' || ($post->post_type === 'page' && in_array($post->post_name, OWEN_PAGES, true))) owen_schedule_rebuild();
}, 10, 2);
add_action('trashed_post', fn(int $id) => get_post_type($id) === 'cushion' && owen_schedule_rebuild());
add_action('update_option_owen_slides', 'owen_schedule_rebuild');

add_action('owen_rebuild', function () {
    $repo = (string) get_option('owen_github_repo', '');
    $token = (string) get_option('owen_github_token', '');
    if (!$repo || !$token) return;
    // Starts the deploy workflow. The token needs only Actions: Read and write, so it can't change code.
    $response = wp_remote_post("https://api.github.com/repos/$repo/actions/workflows/deploy-cloudflare.yml/dispatches", [
        'headers' => [
            'Authorization' => "Bearer $token",
            'Accept' => 'application/vnd.github+json',
            'User-Agent' => 'owen-cms',
        ],
        'body' => wp_json_encode(['ref' => 'main', 'inputs' => ['reason' => 'wordpress']]),
        'timeout' => 15,
    ]);
    if (is_wp_error($response) || wp_remote_retrieve_response_code($response) >= 300) {
        // Try again in five minutes rather than leave the site out of date.
        wp_schedule_single_event(time() + 300, 'owen_rebuild');
    }
});
