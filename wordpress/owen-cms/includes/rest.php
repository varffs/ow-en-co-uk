<?php
defined('ABSPATH') || exit;

add_action('rest_api_init', function () {
    // Everything the site's build reads, published content only. Public: it is what the site shows anyway.
    register_rest_route('owen/v1', '/content', [
        'methods' => 'GET',
        'permission_callback' => '__return_true',
        'callback' => 'owen_rest_content',
    ]);
    // The shop marks cushions sold after an online sale.
    register_rest_route('owen/v1', '/sold', [
        'methods' => 'POST',
        'permission_callback' => fn() => current_user_can('owen_mark_sold'),
        'callback' => 'owen_rest_sold',
        'args' => ['slugs' => ['type' => 'array', 'items' => ['type' => 'string'], 'required' => true, 'maxItems' => 50]],
    ]);
});

/** A photo as the build needs it: where to download it, its description, size and when it last changed. */
function owen_rest_photo(int $id): ?array {
    $url = wp_attachment_is_image($id) ? wp_get_attachment_url($id) : false;
    if (!$url) return null;
    $meta = wp_get_attachment_metadata($id) ?: [];
    return [
        'id' => $id,
        'url' => $url,
        'alt' => trim((string) get_post_meta($id, '_wp_attachment_image_alt', true)),
        'width' => (int) ($meta['width'] ?? 0),
        'height' => (int) ($meta['height'] ?? 0),
        'modified' => get_post_modified_time('U', true, $id),
    ];
}

function owen_rest_photos($ids): array {
    return array_values(array_filter(array_map('owen_rest_photo', array_map('intval', (array) $ids))));
}

function owen_rest_content(): array {
    $cushions = get_posts(['post_type' => 'cushion', 'post_status' => 'publish', 'has_password' => false, 'numberposts' => -1, 'orderby' => ['menu_order' => 'ASC', 'ID' => 'ASC']]);
    $pages = get_posts(['post_type' => 'page', 'post_status' => 'publish', 'has_password' => false, 'numberposts' => -1, 'post_name__in' => OWEN_PAGES]);
    return [
        'cushions' => array_map(fn(WP_Post $c) => [
            'slug' => $c->post_name,
            'name' => get_the_title($c),
            'order' => (int) $c->menu_order,
            'story' => (string) get_post_meta($c->ID, 'owen_story', true),
            'price' => (float) get_post_meta($c->ID, 'owen_price', true),
            'breed' => (string) get_post_meta($c->ID, 'owen_breed', true),
            'size' => (string) get_post_meta($c->ID, 'owen_size', true),
            'cutouts' => owen_rest_photos(get_post_meta($c->ID, 'owen_cutouts', true)),
            'shoot' => owen_rest_photos(get_post_meta($c->ID, 'owen_shoot', true)),
            'sold' => (bool) get_post_meta($c->ID, 'owen_sold', true),
        ], $cushions),
        'pages' => array_map(fn(WP_Post $p) => [
            'slug' => $p->post_name,
            'content' => apply_filters('the_content', $p->post_content),
            'photos' => owen_rest_photos(get_post_meta($p->ID, 'owen_photos', true)),
        ], $pages),
        'slides' => owen_rest_photos(get_option('owen_slides', [])),
    ];
}

function owen_rest_sold(WP_REST_Request $request): array {
    $sold = [];
    $missing = [];
    foreach ((array) $request['slugs'] as $slug) {
        $found = get_posts(['post_type' => 'cushion', 'name' => sanitize_title($slug), 'post_status' => 'any', 'numberposts' => 1]);
        if (!$found) {
            $missing[] = $slug;
            continue;
        }
        update_post_meta($found[0]->ID, 'owen_sold', true);
        $sold[] = $found[0]->post_name;
    }
    return ['sold' => $sold, 'missing' => $missing];
}
