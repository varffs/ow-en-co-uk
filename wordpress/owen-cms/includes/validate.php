<?php
defined('ABSPATH') || exit;

/*
 * A cushion the site can't show (a photo without a description, no price, a missing field) would stop every
 * rebuild of the site, including the ones after sales. So it isn't published: it stays a draft, and the edit
 * screen says what's missing.
 */
function owen_cushion_problems(int $id): array {
    $problems = [];
    if (trim(get_the_title($id)) === '') $problems[] = 'a name';
    foreach (['owen_story' => 'a story', 'owen_breed' => 'a breed', 'owen_size' => 'a size'] as $key => $label) {
        if (trim((string) get_post_meta($id, $key, true)) === '') $problems[] = $label;
    }
    if ((float) get_post_meta($id, 'owen_price', true) <= 0) $problems[] = 'a price';
    $cutouts = array_filter((array) get_post_meta($id, 'owen_cutouts', true));
    if (!$cutouts) $problems[] = 'at least one cutout photo';
    foreach (array_merge($cutouts, array_filter((array) get_post_meta($id, 'owen_shoot', true))) as $photo) {
        if (trim((string) get_post_meta((int) $photo, '_wp_attachment_image_alt', true)) === '') {
            $problems[] = 'a description (alt text) for ' . basename((string) get_attached_file((int) $photo));
        }
    }
    return $problems;
}

function owen_check_cushion(int $id): void {
    static $busy = false;
    if ($busy || get_post_status($id) !== 'publish') {
        delete_post_meta($id, 'owen_problems');
        return;
    }
    $problems = owen_cushion_problems($id);
    if (!$problems) {
        delete_post_meta($id, 'owen_problems');
        return;
    }
    $busy = true;
    wp_update_post(['ID' => $id, 'post_status' => 'draft']);
    $busy = false;
    update_post_meta($id, 'owen_problems', $problems);
}

// After the fields are saved: the REST API (block editor and the shop's tools), and the classic edit screen.
add_action('rest_after_insert_cushion', fn(WP_Post $post) => owen_check_cushion($post->ID));
// During a REST save, save_post runs before the fields are written; the REST hook above covers those.
add_action('save_post_cushion', function (int $id) {
    if (!(defined('REST_REQUEST') && REST_REQUEST)) owen_check_cushion($id);
}, 20);

add_action('admin_notices', function () {
    $screen = get_current_screen();
    if (!$screen || $screen->post_type !== 'cushion' || $screen->base !== 'post' || empty($_GET['post'])) return;
    $problems = (array) get_post_meta((int) $_GET['post'], 'owen_problems', true);
    if (!array_filter($problems)) return;
    echo '<div class="notice notice-error"><p><strong>Not published yet.</strong> This cushion needs ' . esc_html(implode(', ', $problems)) . '. It has been saved as a draft.</p></div>';
});

// Read-only, so tools using the REST API can see why a cushion wasn't published.
add_action('rest_api_init', function () {
    register_rest_field('cushion', 'owen_problems', ['get_callback' => fn($post) => array_values(array_filter((array) get_post_meta($post['id'], 'owen_problems', true)))]);
});
