<?php
defined('ABSPATH') || exit;

/* Cushion edit screen: plain fields, no body text. */
add_action('add_meta_boxes_cushion', function () {
    add_meta_box('owen-cushion', 'Cushion', 'owen_cushion_box', 'cushion', 'normal', 'high');
    remove_meta_box('postcustom', 'cushion', 'normal');
});

function owen_cushion_box(WP_Post $post): void {
    wp_nonce_field('owen_cushion', 'owen_cushion_nonce');
    $get = fn($key) => get_post_meta($post->ID, $key, true);
    if ($post->post_status === 'publish') {
        echo '<p class="description">This cushion\'s address (<code>/shop/' . esc_html($post->post_name) . '/</code>) is fixed now it is published: saved baskets use it.</p>';
    }
    printf('<p><label><strong>Story</strong><br><textarea name="owen_story" rows="4" style="width:100%%">%s</textarea></label></p>', esc_textarea((string) $get('owen_story')));
    printf('<p><label><strong>Price (£)</strong><br><input type="number" name="owen_price" min="1" step="0.01" value="%s"></label></p>', esc_attr((string) $get('owen_price')));
    foreach (['owen_breed' => 'Breed', 'owen_size' => 'Size'] as $key => $label) {
        printf('<p><label><strong>%s</strong><br><input type="text" name="%s" value="%s" style="width:100%%"></label></p>', esc_html($label), esc_attr($key), esc_attr((string) $get($key)));
    }
    owen_photo_field('owen_cutouts', (array) $get('owen_cutouts'), 'Cutout photos (the first shows in the shop grid, the second on hover)');
    owen_photo_field('owen_shoot', (array) $get('owen_shoot'), 'Photo shoot pictures');
    printf('<p><label><input type="checkbox" name="owen_sold" value="1" %s> Sold</label><br><span class="description">Ticked by the shop after an online sale. Tick it for a cushion sold elsewhere; untick it to put a cushion back on sale.</span></p>', checked((bool) $get('owen_sold'), true, false));
}

add_action('save_post_cushion', function (int $id) {
    if (!isset($_POST['owen_cushion_nonce']) || !wp_verify_nonce(sanitize_key($_POST['owen_cushion_nonce']), 'owen_cushion')) return;
    if (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) return;
    if (!current_user_can('edit_post', $id)) return;
    $text = fn($key) => sanitize_text_field(wp_unslash($_POST[$key] ?? ''));
    update_post_meta($id, 'owen_story', sanitize_textarea_field(wp_unslash($_POST['owen_story'] ?? '')));
    update_post_meta($id, 'owen_price', max(0, round((float) ($_POST['owen_price'] ?? 0), 2)));
    update_post_meta($id, 'owen_breed', $text('owen_breed'));
    update_post_meta($id, 'owen_size', $text('owen_size'));
    update_post_meta($id, 'owen_cutouts', owen_parse_ids($text('owen_cutouts')));
    update_post_meta($id, 'owen_shoot', owen_parse_ids($text('owen_shoot')));
    update_post_meta($id, 'owen_sold', !empty($_POST['owen_sold']));
});

/* A published cushion's address never changes: it is also the key saved baskets use. */
add_filter('wp_insert_post_data', function (array $data, array $raw) {
    if ($data['post_type'] !== 'cushion' || empty($raw['ID'])) return $data;
    $before = get_post((int) $raw['ID']);
    if ($before && $before->post_status === 'publish' && $before->post_name) $data['post_name'] = $before->post_name;
    return $data;
}, 10, 2);

/* Pages: Story and Contact get a photo field with the number of photos the site places. */
add_action('add_meta_boxes_page', function (WP_Post $post) {
    $want = OWEN_PAGE_PHOTOS[$post->post_name] ?? null;
    if (!$want) return;
    add_meta_box('owen-page-photos', 'Photos', function (WP_Post $post) use ($want) {
        wp_nonce_field('owen_page', 'owen_page_nonce');
        $where = $post->post_name === 'story' ? 'in pairs, after the first and third paragraphs' : 'after the text';
        echo '<p class="description">The site places these ' . esc_html($where) . '.</p>';
        owen_photo_field('owen_photos', (array) get_post_meta($post->ID, 'owen_photos', true), 'Photos', $want);
    }, 'page', 'normal');
});

add_action('save_post_page', function (int $id) {
    if (!isset($_POST['owen_page_nonce']) || !wp_verify_nonce(sanitize_key($_POST['owen_page_nonce']), 'owen_page')) return;
    if (!current_user_can('edit_page', $id)) return;
    update_post_meta($id, 'owen_photos', owen_parse_ids(sanitize_text_field(wp_unslash($_POST['owen_photos'] ?? ''))));
});

/* The text editor only offers what the site can show on each page. */
add_filter('allowed_block_types_all', function ($allowed, WP_Block_Editor_Context $context) {
    $post = $context->post;
    if (!$post || $post->post_type !== 'page') return $allowed;
    if (in_array($post->post_name, ['terms', 'privacy'], true)) return ['core/paragraph', 'core/heading', 'core/list', 'core/list-item'];
    return ['core/paragraph'];
}, 10, 2);
