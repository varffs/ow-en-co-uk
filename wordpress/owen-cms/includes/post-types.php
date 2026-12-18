<?php
defined('ABSPATH') || exit;

add_action('init', 'owen_register_post_types');
function owen_register_post_types(): void {
    register_post_type('cushion', [
        'labels' => [
            'name' => 'Cushions',
            'singular_name' => 'Cushion',
            'add_new_item' => 'Add cushion',
            'edit_item' => 'Edit cushion',
        ],
        'public' => false,
        'show_ui' => true,
        'show_in_rest' => true,
        'menu_icon' => 'dashicons-heart',
        'menu_position' => 5,
        // Title is the cushion's name; the order field sets its place in the shop grid.
        'supports' => ['title', 'page-attributes'],
        'hierarchical' => false,
    ]);
}
