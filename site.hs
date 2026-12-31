--------------------------------------------------------------------------------
{-# LANGUAGE OverloadedStrings #-}
import           Control.Monad (filterM)
import           Data.Char (isDigit, toLower)
import           Data.List (groupBy, sortBy)
import           Data.Maybe (fromMaybe)
import           Data.Ord (comparing)
import           Hakyll


--------------------------------------------------------------------------------
main :: IO ()
main = hakyll $ do
    match "images/*" $ do
        route   idRoute
        compile copyFileCompiler

    match "js/script.js" $ do
        route   idRoute
        compile copyFileCompiler

    match "css/*" $ do
        route   idRoute
        compile compressCssCompiler

    match "about.md" $ do
        route   $ setExtension "html"
        compile $ pandocCompiler
            >>= loadAndApplyTemplate "templates/about-t.html" postCtx
            >>= loadAndApplyTemplate "templates/default.html" postCtx
            >>= relativizeUrls

    match (fromList ["work.markdown", "colophon.markdown"]) $ do
        route   $ setExtension "html"
        compile $ pandocCompiler
            >>= loadAndApplyTemplate "templates/about-t.html" defaultContext
            >>= loadAndApplyTemplate "templates/default.html" defaultContext
            >>= relativizeUrls

    match "projects/*" $ do
        route $ setExtension "html"
        compile $ do
            let projectCtx =
                    constField "pageEyebrow" "Portfolio" `mappend`
                    defaultContext
            pandocCompiler
                >>= loadAndApplyTemplate "templates/project.html" defaultContext
                >>= loadAndApplyTemplate "templates/default.html" projectCtx
                >>= relativizeUrls

    match "contact.markdown" $ do
        route $ setExtension "html"
        compile $ do
            projects <- sortBy (comparing itemIdentifier) <$> loadAll "projects/*"
            let portfolioCtx =
                    listField "projects" defaultContext (return projects) `mappend`
                    defaultContext

            pandocCompiler
                >>= loadAndApplyTemplate "templates/portfolio.html" portfolioCtx
                >>= loadAndApplyTemplate "templates/default.html" portfolioCtx
                >>= relativizeUrls

    matchMetadata "posts/*" isPublished $ do
        route $ setExtension "html"
        compile $ pandocCompiler
            >>= loadAndApplyTemplate "templates/post.html"    postCtx
            >>= loadAndApplyTemplate "templates/default.html" postCtx
            >>= relativizeUrls

    create ["archive.html"] $ do
        route idRoute
        compile $ do
            posts <- recentFirst =<< loadPublishedPosts
            taggedPosts <- mapM (\p -> do
                yr <- getPostYear (itemIdentifier p)
                return (yr, p)) posts
            let grouped =
                    map (\grp -> (fst (head grp), map snd grp)) $
                    groupBy (\a b -> fst a == fst b) taggedPosts
                groupCtx =
                    field "year" (return . fst . itemBody) `mappend`
                    listFieldWith "posts" contentsPostCtx (return . snd . itemBody)
                groupItems = map makeItem grouped
                postsField =
                    if null grouped
                    then mempty
                    else listField "postGroups" groupCtx (sequence groupItems)
            projects <- sortBy (comparing itemIdentifier) <$> loadAll "projects/*"
            let archiveCtx =
                    postsField `mappend`
                    listField "projects" defaultContext (return projects) `mappend`
                    constField "title" "Contents"                         `mappend`
                    defaultContext

            makeItem ""
                >>= loadAndApplyTemplate "templates/archive.html" archiveCtx
                >>= loadAndApplyTemplate "templates/default.html" archiveCtx
                >>= relativizeUrls


    match "index.html" $ do
        route idRoute
        compile $ do
            posts <- recentFirst =<< loadPublishedPosts
            let postsField =
                    if null posts
                    then mempty
                    else listField "posts" postCtx (return posts)
                indexCtx =
                    postsField `mappend`
                    constField "title" "Home" `mappend`
                    defaultContext

            getResourceBody
                >>= applyAsTemplate indexCtx
                >>= loadAndApplyTemplate "templates/default.html" indexCtx
                >>= relativizeUrls

    match "templates/*" $ compile templateCompiler

    match "fonts/*" $ do
        route idRoute
        compile copyFileCompiler



--------------------------------------------------------------------------------
isPublished :: Metadata -> Bool
isPublished meta =
    case lookupString "draft" meta of
        Just s  -> map toLower s `notElem` ["true", "yes", "1"]
        Nothing -> True

loadPublishedPosts :: Compiler [Item String]
loadPublishedPosts = do
    idents <- getMatches "posts/*"
    published <- filterM (\i -> isPublished <$> getMetadata i) idents
    mapM load published

getPostYear :: MonadMetadata m => Identifier -> m String
getPostYear ident = do
    mDate <- getMetadataField ident "date"
    let fromMeta = case mDate of
            Just d | length d >= 4 && all isDigit (take 4 d) -> Just (take 4 d)
            _ -> Nothing
        fname = reverse $ takeWhile (/= '/') $ reverse (toFilePath ident)
        fromFile = if length fname >= 4 && all isDigit (take 4 fname)
                   then take 4 fname
                   else "Other"
    return $ fromMaybe fromFile fromMeta

contentsPostCtx :: Context String
contentsPostCtx =
    dateField "dateShort" "%b %e" `mappend`
    postCtx

postCtx :: Context String
postCtx =
    dateField "date" "%B %e, %Y" `mappend`
    defaultContext

