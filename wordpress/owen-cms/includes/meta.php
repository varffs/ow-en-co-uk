<?php
defined('ABSPATH') || exit;

/** Cushion fields. Prices are in pounds here; the site works in pence. */
function owen_cushion_fields(): array {
    return [
        'owen_story' => ['type' => 'string', 'label' => 'Story'],
        'owen_price' => ['type' => 'number', 'label' => 'Price (£)'],
        'owen_breed' => ['type' => 'string', 'label' => 'Breed'],
        'owen_size' => ['type' => 'string', 'label' => 'Size'],
        'owen_cutouts' => ['type' => 'photos', 'label' => 'Cutout photos (first in the shop grid, second on hover)'],
        'owen_shoot' => ['type' => 'photos', 'label' => 'Photo shoot pictures'],
        'owen_sold' => ['type' => 'boolean', 'label' => 'Sold'],
    ];
}

add_action('init', 'owen_register_meta');
function owen_register_meta(): void {
    $ids = ['type' => 'array', 'items' => ['type' => 'integer']];
    foreach (owen_cushion_fields() as $key => $field) {
        $photos = $field['type'] === 'photos';
        register_post_meta('cushion', $key, [
            'type' => $photos ? 'array' : $field['type'],
            'single' => true,
            'default' => $photos ? [] : ($field['type'] === 'boolean' ? false : ($field['type'] === 'number' ? 0 : '')),
            'show_in_rest' => $photos ? ['schema' => $ids] : true,
            'auth_callback' => fn() => current_user_can('edit_posts'),
        ]);
    }
    register_post_meta('page', 'owen_photos', [
        'type' => 'array',
        'single' => true,
        'default' => [],
        'show_in_rest' => ['schema' => $ids],
        'auth_callback' => fn() => current_user_can('edit_pages'),
    ]);
}

/** Attachment ids from a comma-separated form value, keeping order and only real images. */
function owen_parse_ids(string $value): array {
    $ids = array_filter(array_map('intval', explode(',', $value)));
    return array_values(array_filter($ids, fn($id) => wp_attachment_is_image($id)));
}
