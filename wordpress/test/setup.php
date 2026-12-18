<?php
// Test setup for WordPress Playground (wordpress/test/check.mjs): sample cushions, pages, slideshow,
// a shop user with an application password, and a record of outgoing HTTP requests instead of sending them.
require '/wordpress/wp-load.php';
require_once ABSPATH . 'wp-admin/includes/image.php';
require_once ABSPATH . 'wp-admin/includes/file.php';
require_once ABSPATH . 'wp-admin/includes/media.php';

function owen_test_image(string $file, string $alt): int {
    $upload = wp_upload_bits(basename($file), null, file_get_contents($file));
    $id = wp_insert_attachment(['post_mime_type' => 'image/webp', 'post_title' => basename($file), 'post_status' => 'inherit'], $upload['file']);
    wp_update_attachment_metadata($id, wp_generate_attachment_metadata($id, $upload['file']));
    if ($alt) update_post_meta($id, '_wp_attachment_image_alt', $alt);
    return $id;
}

$a = '/owen-assets';
$front = owen_test_image("$a/products/01-1.webp", 'Chequered cushion, front');
$back = owen_test_image("$a/products/01-2.webp", 'Chequered cushion, back');
$plain = owen_test_image("$a/products/02-1.webp", 'Swirl cushion, front');
$noAlt = owen_test_image("$a/products/03-1.webp", '');
$shoot = [];
foreach (['6750', '6842', '6911', 'doorway'] as $name) $shoot[] = owen_test_image("$a/photos/$name.webp", "Shoot photo $name");

$cushion = fn($title, $order, $status, $meta) => wp_insert_post([
    'post_type' => 'cushion', 'post_title' => $title, 'post_status' => $status, 'menu_order' => $order,
    'meta_input' => $meta,
]);
$c1 = $cushion('Bramble', 2, 'publish', ['owen_story' => 'Made from a Herdwick fleece.', 'owen_price' => 425, 'owen_breed' => 'Herdwick', 'owen_size' => '45cm x 45cm', 'owen_cutouts' => [$front, $back], 'owen_shoot' => [$shoot[0]], 'owen_sold' => false]);
$c2 = $cushion('Swirl', 1, 'publish', ['owen_story' => 'A spiral.', 'owen_price' => 399.5, 'owen_breed' => 'Jacob', 'owen_size' => '40cm', 'owen_cutouts' => [$plain], 'owen_sold' => false]);
$locked = $cushion('Locked', 4, 'publish', ['owen_story' => 'Secret.', 'owen_price' => 100, 'owen_breed' => 'x', 'owen_size' => 'x', 'owen_cutouts' => [$plain]]);
wp_update_post(['ID' => $locked, 'post_password' => 'secret']);
$pdf = wp_insert_attachment(['post_mime_type' => 'application/pdf', 'post_title' => 'Invoice', 'post_status' => 'inherit'], wp_upload_bits('invoice.pdf', null, '%PDF-1.4')['file']);
$cushion('Draft', 3, 'draft', ['owen_story' => 'Not ready.', 'owen_price' => 100, 'owen_breed' => 'x', 'owen_size' => 'x', 'owen_cutouts' => [$plain]]);

$page = fn($slug, $title, $content, $photos = []) => wp_insert_post([
    'post_type' => 'page', 'post_name' => $slug, 'post_title' => $title, 'post_status' => 'publish',
    'post_content' => $content, 'meta_input' => ['owen_photos' => $photos],
]);
$p = fn($text) => "<!-- wp:paragraph --><p>$text</p><!-- /wp:paragraph -->";
$page('story', 'Story', $p('One.') . $p('Two <a href="https://example.com">link</a>.') . $p('Three.') . $p('Four.') . '<script>alert(1)</script>', $shoot);
$page('contact', 'Contact', $p('Write to us.'), [$shoot[2]]);
$page('shop', 'Shop', $p('Every cushion is one of a kind.'));
$page('terms', 'Terms', "<!-- wp:heading --><h2>Returns</h2><!-- /wp:heading -->" . $p('Fourteen days.') . "<!-- wp:list --><ul><li>One</li><li>Two</li></ul><!-- /wp:list -->");
$page('privacy', 'Privacy', $p('Stripe takes payment.'));
update_option('owen_slides', [$shoot[3], $shoot[1]]);
update_option('owen_github_token', 'test-token');
update_option('owen_github_repo', 'example/ow-en');

owen_add_roles();
$shopUser = wp_insert_user(['user_login' => 'shop', 'user_pass' => wp_generate_password(), 'role' => 'owen_shop']);
[$shopPassword] = WP_Application_Passwords::create_new_application_password($shopUser, ['name' => 'worker']);
$adminPassword = WP_Application_Passwords::create_new_application_password(1, ['name' => 'test'])[0];
$writer = wp_insert_user(['user_login' => 'writer', 'user_pass' => wp_generate_password(), 'role' => 'author']);
$writerPassword = WP_Application_Passwords::create_new_application_password($writer, ['name' => 'test'])[0];

file_put_contents(wp_upload_dir()['basedir'] . '/owen-test.json', json_encode([
    'shop' => ['user' => 'shop', 'password' => $shopPassword],
    'admin' => ['user' => 'admin', 'password' => $adminPassword],
    'writer' => ['user' => 'writer', 'password' => $writerPassword],
    'pdf' => $pdf, 'image' => $plain, 'noAltImage' => $noAlt,
    'cushions' => [$c1, $c2], 'noAlt' => $noAlt,
]));
